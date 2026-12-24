import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ErrorDeJuego, GRACIAS, Mesa, PAUSAS, RONDAS, TIEMPOS, TOPE_COLUMNAS } from './mesa.js';
import { CATEGORIAS } from './palabras.js';
import { qrcode } from './qr.mjs';
import { direcciones, esEstePC, ipsPropias } from './red.js';

const RAIZ = fileURLToPath(new URL('.', import.meta.url));
const PUBLICO = join(RAIZ, 'publico');
const DATOS = process.env.STOP_DATOS ?? join(RAIZ, 'datos');
const PUERTO = Number(process.env.STOP_PUERTO ?? 2413);
if (process.env.STOP_URL && !/^https?:\/\/[^/\s]+\/*$/.test(process.env.STOP_URL)) {
  console.error('STOP_URL debe ser solo la dirección pública, por ejemplo https://mi-pc.ejemplo.net');
  process.exit(1);
}
const ARCHIVO = join(DATOS, 'partida.json');
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.svg': 'image/svg+xml',
};

const catalogo = { categorias: CATEGORIAS, rondas: RONDAS, tiempos: TIEMPOS, gracias: GRACIAS, tope: TOPE_COLUMNAS };
const publicoConectado = new Map();
const hostsConectados = new Set();
const enviar = (res, evento, datos) => res.write(`event: ${evento}\ndata: ${JSON.stringify(datos)}\n\n`);

const PUBLICA = process.env.STOP_URL?.replace(/\/+$/, '');
const buscarRedes = async () => {
  const locales = await direcciones(PUERTO);
  return PUBLICA ? [{ nombre: 'Internet', url: PUBLICA, internet: true }, ...locales] : locales;
};
let redes = await buscarRedes();
const alHost = () => {
  const vista = { ...mesa.vistaHost(), redes };
  for (const res of hostsConectados) enviar(res, 'estado', vista);
};
const mesa = new Mesa({
  pausas: { ...PAUSAS, ...JSON.parse(process.env.STOP_PAUSAS ?? '{}') },
  alEscribir: alHost,
  alCambiar() {
    alHost();
    for (const [res, id] of publicoConectado) {
      const jugador = mesa.jugadores.get(id);
      if (jugador && jugador.clave === res.clave) {
        enviar(res, 'estado', mesa.vistaJugador(jugador));
      } else {
        publicoConectado.delete(res);
        if (jugador) jugador.conexiones -= 1;
        enviar(res, 'fuera', {});
        res.end();
      }
    }
  },
});

// -- Respaldo en disco -----------------------------------------------------

try {
  mesa.restaurar(JSON.parse(await readFile(ARCHIVO, 'utf8')));
  console.log(`Partida recuperada: ronda ${mesa.ronda}, ${mesa.jugadores.size} personas.`);
} catch (error) {
  if (error.code !== 'ENOENT') console.error('No se pudo leer la partida guardada; empieza una nueva.', error.message);
  mesa.vaciar();
}
await mkdir(DATOS, { recursive: true });

let pendiente = null;
const escribir = async () => {
  await writeFile(`${ARCHIVO}.nuevo`, JSON.stringify(mesa.aJSON()));
  await rename(`${ARCHIVO}.nuevo`, ARCHIVO);
};
mesa.guardar = () => {
  pendiente ??= setTimeout(() => {
    pendiente = null;
    escribir().catch((error) => console.error('No se pudo guardar la partida.', error.message));
  }, 250);
};

// -- Acciones --------------------------------------------------------------

const delJugador = {
  letra: (j) => mesa.pararLetra(j),
  escribir: (j, d) => mesa.escribir(j, d.ronda, d.hoja),
  stop: (j, d) => mesa.cantarStop(j, d.ronda, d.hoja),
  votar: (j, d) => mesa.votar(j, d.columna, d.id, d.anula === true),
  mirar: (j, d) => mesa.mirar(d.columna, j),
  cerrar: (j) => mesa.cerrarRonda(j),
  salir: (j) => mesa.quitar(j.id),
};
const delHost = {
  configurar: (d) => mesa.configurar(d),
  empezar: () => mesa.empezar(),
  letra: () => mesa.pararLetra(),
  'cambiar-letra': () => mesa.cambiarLetra(),
  parar: () => mesa.parar('host'),
  mirar: (d) => mesa.mirar(d.columna),
  fallar: (d) => mesa.fallar(d.id, d.puntos ?? null),
  cerrar: () => mesa.cerrarRonda(),
  volver: () => mesa.volver(),
  seguir: () => mesa.seguir(),
  terminar: () => mesa.terminar(),
  otra: () => mesa.otraRonda(),
  nueva: () => mesa.nuevaPartida(),
  reiniciar: () => mesa.reiniciarTodo(),
  quitar: (d) => mesa.quitar(d.id),
  liberar: (d) => mesa.liberar(d.id),
};

const json = (res, codigo, datos) => {
  res.writeHead(codigo, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(datos ?? {}));
};

async function leerCuerpo(req) {
  let texto = '';
  for await (const trozo of req) {
    texto += trozo;
    if (texto.length > 4096) throw new ErrorDeJuego('El mensaje es demasiado largo.');
  }
  try {
    const datos = JSON.parse(texto || '{}');
    if (datos && typeof datos === 'object' && !Array.isArray(datos)) return datos;
  } catch { /* cae al error de abajo */ }
  throw new ErrorDeJuego('El mensaje no se entiende.');
}

// El nombre de la dirección también cuenta, contra páginas ajenas que apunten a este PC.
// Lo que llega por un túnel sale de este mismo PC, pero viene reenviado: nunca es el host.
const esHost = (req) => {
  if (['x-forwarded-for', 'x-forwarded-host', 'forwarded', 'cf-connecting-ip'].some((h) => req.headers[h])) return false;
  const nombre = (req.headers.host ?? '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  return esEstePC(req.socket.remoteAddress) && (nombre === 'localhost' || ipsPropias().has(nombre));
};

async function accion(req, res, ruta) {
  if (req.headers['x-stop'] !== '1') return json(res, 403, { error: 'Petición no permitida.' });
  const [, zona, nombre] = ruta.split('/');
  const datos = await leerCuerpo(req);
  if (zona === 'host') {
    if (!esHost(req)) return json(res, 403, { error: 'Solo el PC del host puede hacer eso.' });
    if (!Object.hasOwn(delHost, nombre)) return json(res, 404, { error: 'Esa acción no existe.' });
    return json(res, 200, delHost[nombre](datos));
  }
  if (nombre === 'entrar') return json(res, 200, { clave: mesa.entrar(datos.nombre).clave });
  const jugador = mesa.porClave(datos.clave);
  if (!jugador) return json(res, 401, { error: 'Tu hoja ya no está en la mesa. Entra de nuevo.' });
  if (!Object.hasOwn(delJugador, nombre)) return json(res, 404, { error: 'Esa acción no existe.' });
  return json(res, 200, delJugador[nombre](jugador, datos));
}

// -- Canales en vivo -------------------------------------------------------

const abrirCanal = (res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  res.write('retry: 1500\n\n');
};

function canalJugador(req, res, clave) {
  const jugador = mesa.porClave(clave);
  abrirCanal(res);
  if (!jugador) {
    enviar(res, 'fuera', {});
    return res.end();
  }
  res.clave = clave;
  publicoConectado.set(res, jugador.id);
  jugador.conexiones += 1;
  if (jugador.conexiones === 1) mesa.alCambiar();
  else enviar(res, 'estado', mesa.vistaJugador(jugador));
  req.on('close', () => {
    if (!publicoConectado.delete(res)) return;
    jugador.conexiones -= 1;
    if (jugador.conexiones === 0) mesa.alCambiar();
  });
}

async function canalHost(req, res) {
  redes = await buscarRedes();
  abrirCanal(res);
  hostsConectados.add(res);
  enviar(res, 'catalogo', catalogo);
  enviar(res, 'estado', { ...mesa.vistaHost(), redes });
  req.on('close', () => hostsConectados.delete(res));
}

setInterval(() => {
  for (const res of [...hostsConectados, ...publicoConectado.keys()]) res.write(': sigue\n\n');
}, 15000).unref();

// -- Archivos --------------------------------------------------------------

async function archivo(res, ruta, codigo = 200) {
  const destino = normalize(join(PUBLICO, ruta));
  if (!destino.startsWith(PUBLICO + sep)) return json(res, 404, { error: 'No existe.' });
  try {
    const contenido = await readFile(destino);
    const fijo = /\.(woff2|mp3|mp4)$/.test(destino);
    res.writeHead(codigo, {
      'content-type': TIPOS[extname(destino)] ?? 'text/plain; charset=utf-8',
      'content-length': contenido.length,
      'cache-control': fijo ? 'max-age=86400' : 'no-cache',
      'x-content-type-options': 'nosniff',
    });
    res.end(contenido);
  } catch {
    json(res, 404, { error: 'No existe.' });
  }
}

function dibujarQR(res, texto) {
  if (!redes.some((r) => r.url === texto)) return json(res, 404, { error: 'No existe.' });
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  const lado = qr.getModuleCount();
  let trazo = '';
  for (let f = 0; f < lado; f++) for (let c = 0; c < lado; c++) if (qr.isDark(f, c)) trazo += `M${c} ${f}h1v1h-1z`;
  res.writeHead(200, { 'content-type': TIPOS['.svg'], 'cache-control': 'no-store' });
  res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges"><path fill="#06231b" d="${trazo}"/></svg>`);
}

const servidor = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://stop');
    const ruta = decodeURIComponent(url.pathname);
    if (req.method === 'POST') return await accion(req, res, ruta);
    if (req.method !== 'GET') return json(res, 405, { error: 'Método no permitido.' });
    if (ruta === '/') return await archivo(res, 'jugador.html');
    if (ruta === '/eventos') return canalJugador(req, res, url.searchParams.get('clave'));
    if (ruta === '/host' || ruta.startsWith('/host/') || ruta === '/qr.svg') {
      if (!esHost(req)) return await archivo(res, 'solo-host.html', 403);
      if (ruta === '/host/eventos') return await canalHost(req, res);
      if (ruta === '/qr.svg') return dibujarQR(res, url.searchParams.get('url'));
      return await archivo(res, 'host.html');
    }
    return await archivo(res, ruta);
  } catch (error) {
    if (res.headersSent) return res.end();
    if (error instanceof ErrorDeJuego) return json(res, 409, { error: error.message });
    if (error instanceof URIError) return json(res, 400, { error: 'La dirección no se entiende.' });
    console.error(error);
    return json(res, 500, { error: 'Algo falló en el servidor.' });
  }
});

const abrirNavegador = (url) => {
  const [programa, ...datos] = { win32: ['cmd', '/c', 'start', '', url], darwin: ['open', url] }[process.platform] ?? ['xdg-open', url];
  spawn(programa, datos, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
};

servidor.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `El puerto ${PUERTO} ya está ocupado: ¿el juego ya está abierto?` : error.message);
  process.exit(1);
});
servidor.listen(PUERTO, '0.0.0.0', () => {
  console.log(`Host:      http://localhost:${PUERTO}/host`);
  for (const r of redes) console.log(`Jugadores: ${r.url}   ${r.nombre}`);
  if (process.argv.includes('--abrir')) abrirNavegador(`http://localhost:${PUERTO}/host`);
});

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, async () => {
    if (pendiente) await escribir().catch(() => {});
    process.exit(0);
  });
}
