import { $, Aro, MOTIVOS, celebrar, el, ficha, lista, marcadores, miles, pedir, podio, senal } from '/comun.js';
import { Luces } from '/luces.js';
import { Ruleta } from '/ruleta.js';
import { Sonido } from '/sonido.js';
import { empiezaCon, plano } from '/texto.js';

const memoria = {
  get clave() { return localStorage.getItem('stop-clave'); },
  set clave(v) { v ? localStorage.setItem('stop-clave', v) : localStorage.removeItem('stop-clave'); },
};
const sonido = new Sonido({ efectos: localStorage.getItem('stop-efectos') !== 'no', voz: false, musica: false });
const reloj = new Aro($('#reloj'), {
  bombillos: 28,
  alSegundo(queda) {
    if (queda === 10) luces.modo('tension');
    if (queda <= 10 && queda > 0) sonido.segundo(queda);
  },
});
const ruleta = new Ruleta($('#ruleta'), { base: false, alTic: (frenando) => { if (frenando) sonido.tic(true); } });
const luces = new Luces($('#luces'));
new Luces($('#luces-entrada'));
const fichaDe = (letra) => ficha(letra, e.bolsa.indexOf(letra) % 5);

let e = null;
let canal = null;
let avisoHasta = null;
let enviarLuego = null;
let hojaPintada = '';

const accion = (nombre, datos) => pedir(`/api/${nombre}`, { clave: memoria.clave, ...datos });

// El navegador solo deja vibrar después del primer toque.
const vibrar = (ritmo) => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ritmo); };

function avisar(texto) {
  clearTimeout(avisoHasta);
  $('#aviso').textContent = texto;
  $('#aviso').hidden = false;
  avisoHasta = setTimeout(() => { $('#aviso').hidden = true; }, 4000);
}

// -- Entrada -----------------------------------------------------------------

$('#titular').append(senal());

function mostrarEntrada(texto = '') {
  canal?.close();
  canal = null;
  e = null;
  hojaPintada = '';
  memoria.clave = null;
  ruleta.parar();
  reloj.quitar();
  for (const id of ['mesa', 'corte', 'frenazo']) $(`#${id}`).hidden = true;
  $('#entrada').hidden = false;
  $('#error').textContent = texto;
  $('#nombre').value = localStorage.getItem('stop-nombre') ?? '';
}

$('#formulario').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const nombre = $('#nombre').value;
  try {
    const { clave } = await pedir('/api/entrar', { nombre });
    memoria.clave = clave;
    localStorage.setItem('stop-nombre', nombre.trim());
    $('#nombre').blur();
    conectar();
  } catch (error) {
    $('#error').textContent = error.message;
    $('#nombre').focus();
  }
});

// -- Celular despierto -------------------------------------------------------
// Sin HTTPS el navegador no deja usar Wake Lock; un video mudo en bucle hace lo mismo.

const video = el('video', { src: '/despierto.mp4', loop: true, playsinline: true, 'aria-hidden': 'true', tabindex: '-1', style: 'position:fixed;width:1px;height:1px;opacity:.01;pointer-events:none' });
document.body.append(video);
const despertar = () => {
  sonido.activar();
  if (e && matchMedia('(pointer: coarse)').matches && video.paused) video.play().catch(() => {});
};
for (const evento of ['pointerup', 'keydown']) addEventListener(evento, despertar, { capture: true });

const pintarSonido = () => $('#sonido').setAttribute('aria-pressed', sonido.activos.efectos);
pintarSonido();
$('#sonido').addEventListener('click', () => {
  sonido.ajustar('efectos', !sonido.activos.efectos);
  localStorage.setItem('stop-efectos', sonido.activos.efectos ? 'si' : 'no');
  pintarSonido();
});

// El teclado del celular tapa la página en vez de achicarla: la mesa sigue la parte visible.
const ajustarAlto = () => {
  const v = visualViewport;
  $('#mesa').style.setProperty('--alto', `${v.height}px`);
  $('#mesa').style.setProperty('--arriba', `${v.offsetTop}px`);
};
if (window.visualViewport) {
  visualViewport.addEventListener('resize', ajustarAlto);
  visualViewport.addEventListener('scroll', ajustarAlto);
  ajustarAlto();
}

// -- Hoja --------------------------------------------------------------------

const campos = () => [...$('#hoja').querySelectorAll('input')];
const hoja = () => campos().map((c) => c.value);

function armarHoja() {
  const cual = `${e.ronda} ${e.letra} ${e.columnas.join('|')}`;
  if (cual === hojaPintada) return;
  hojaPintada = cual;
  $('#hoja').replaceChildren(...e.columnas.map((c, i) => {
    const ultimo = i === e.columnas.length - 1;
    return el('div', { clase: 'linea', 'data-c': i % 5 }, el('label', { for: `c${i}` }, c),
      el('input', { id: `c${i}`, maxlength: 32, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: ultimo ? 'done' : 'next' }),
      el('span', { clase: 'marca' }));
  }));
  campos().forEach((campo, i) => { campo.value = e.yo.hoja[i] ?? ''; });
  $('#hoja').scrollTop = 0;
  revisarHoja();
  $('#tablero-letra').replaceChildren(fichaDe(e.letra));
  // En el celular el teclado solo se abre con un toque de la persona.
  if (matchMedia('(pointer: fine)').matches) campos()[0].focus();
}

function revisarHoja() {
  const estados = campos().map((campo) => {
    const texto = campo.value.trim();
    const bien = empiezaCon(texto, e.letra);
    const linea = campo.parentElement;
    linea.classList.toggle('bien', bien);
    linea.classList.toggle('mal', Boolean(texto) && !bien);
    campo.setAttribute('aria-invalid', Boolean(texto) && !bien);
    $('.marca', linea).textContent = bien ? '✓' : texto ? `Con ${e.letra}` : '';
    return bien;
  });
  const faltan = estados.filter((bien) => !bien).length;
  $('#cantar').disabled = faltan > 0 || e.enGracia;
  $('#cantar-texto').textContent = e.enGracia ? 'Ya cantaron: termina tu hoja' : faltan ? `Te ${faltan === 1 ? 'falta 1 columna' : `faltan ${faltan} columnas`}` : e.gracia ? 'Hoja completa: los demás tendrán 10 segundos' : 'Hoja completa: paran todos';
}

const mandarHoja = () => {
  clearTimeout(enviarLuego);
  enviarLuego = null;
  return accion('escribir', { ronda: e.ronda, hoja: hoja() });
};
$('#hoja').addEventListener('input', () => {
  revisarHoja();
  enviarLuego ??= setTimeout(() => mandarHoja().catch(() => {}), 350);
});
$('#hoja').addEventListener('submit', (ev) => ev.preventDefault());
$('#hoja').addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  if (ev.ctrlKey || ev.metaKey) return $('#cantar').click();
  const todos = campos();
  const aqui = todos.indexOf(ev.target);
  const vacio = [...todos.slice(aqui + 1), ...todos.slice(0, aqui)].find((c) => !empiezaCon(c.value, e.letra));
  if (vacio) vacio.focus();
  else if (!$('#cantar').disabled) $('#cantar').focus();
});
$('#cantar').addEventListener('click', async () => {
  clearTimeout(enviarLuego);
  enviarLuego = null;
  try { await accion('stop', { ronda: e.ronda, hoja: hoja() }); } catch (error) { if (e?.estado === 'escribir') avisar(error.message); }
});
$('#parar-letra').addEventListener('click', () => accion('letra').catch(() => {}));

// -- Pintar ------------------------------------------------------------------

const SECCION = { sala: 'sala', turno: 'turno', letra: 'turno', escribir: 'escribir', stop: 'escribir', revision: 'revision', puntos: 'puntos', final: 'puntos' };

const pintores = {
  sala() {
    $('#sala-gente').textContent = e.personas === 1 ? 'Eres la primera persona en la mesa.' : `Hay ${e.personas} personas en la mesa.`;
    $('#sala-columnas').replaceChildren(...e.columnas.map((c, i) => el('li', { 'data-c': i % 5 }, c)));
  },
  turno(antes) {
    const mia = e.yo.turno;
    const zona = $('#turno');
    ruleta.poner(e.bolsa);
    $('#parar-letra').hidden = !mia;
    if (e.estado === 'turno') {
      zona.dataset.ver = 'ruleta';
      ruleta.girar();
      $('#turno-texto').textContent = mia ? '¡Te toca! Frena la ruleta' : e.turno ? `${e.turno} frena la ruleta` : 'Está por salir la letra';
      return;
    }
    if (antes?.estado === 'letra') return;
    zona.dataset.ver = 'ruleta';
    $('#turno-texto').textContent = '¿Dónde caerá?';
    ruleta.frenar(e.letra, e.frenada, () => {
      if (e?.estado !== 'letra') return;
      zona.dataset.ver = 'letra';
      $('#letra').replaceChildren(fichaDe(e.letra));
      $('#turno-texto').textContent = `¡Con la ${e.letra}!`;
      luces.modo('fiesta');
      sonido.golpe();
      vibrar(60);
    });
  },
  escribir(antes) {
    armarHoja();
    const para = e.estado === 'stop';
    for (const campo of campos()) campo.readOnly = para;
    $('#escribir').classList.toggle('ultimos', e.enGracia);
    $('#tablero-texto').textContent = e.enGracia ? `${e.corte.nombre} cantó stop. ¡Últimos segundos!` : `Todo con ${e.letra}`;
    revisarHoja();
    if (para) { $('#cantar').disabled = true; reloj.quitar(); return; }
    if (antes?.estado !== 'escribir' || antes.enGracia !== e.enGracia || Math.abs((reloj.fin ?? 0) - performance.now() - e.quedan) > 1500) reloj.poner(e.quedan, (e.enGracia ? e.gracia : e.tiempo) * 1000);
  },
  revision(antes) {
    const mia = e.yo.columna;
    $('#revision-ficha').replaceChildren(fichaDe(e.letra));
    $('#revision-columna').textContent = `${e.columnas[e.columna]} con ${e.letra}`;
    const tuya = !e.yo.juega ? 'Entras en la próxima ronda.' : mia?.texto ? `Tu respuesta: ${MOTIVOS[mia.motivo].toLowerCase()}, ${mia.puntos} puntos.` : 'Dejaste esta columna vacía: 0 puntos.';
    $('#revision-texto').textContent = e.yo.revisa ? 'Revisas tú: marca «No vale» en las que no cuentan y pasa a la siguiente columna.' : `Revisa ${e.revisa ?? 'el host'}. ${tuya}`;
    const color = marcadores(e.respuestas);
    const orden = [...e.respuestas].sort((a, b) => plano(a.texto).localeCompare(plano(b.texto), 'es') || a.nombre.localeCompare(b.nombre, 'es'));
    const foco = document.activeElement?.dataset?.de;
    $('#respuestas').replaceChildren(...(orden.length ? orden.map((f) => {
      const m = f.puntos ? color(f) : null;
      return el('li', { clase: f.yo ? 'mia' : '' },
        el('div', {}, el('span', { clase: `texto ${f.puntos ? (m != null ? 'resaltado' : '') : 'tachado'}`, 'data-m': m }, f.texto), el('span', { clase: 'de' }, f.yo ? 'Tu respuesta' : f.nombre)),
        el('span', { clase: 'moneda', 'data-p': f.puntos }, String(f.puntos)),
        !e.yo.revisa ? el('a', { clase: 'no-vale', 'data-de': f.id, href: `https://www.google.com/search?q=${encodeURIComponent(`${f.texto} ${e.columnas[e.columna]}`)}`, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Buscar ${f.texto} en internet` }, 'Buscar')
          : f.yo ? el('span', { clase: 'tuya' }, 'La revisa el host')
          : el('button', { clase: 'no-vale', type: 'button', 'data-de': f.id, 'aria-pressed': String(f.anulada), 'aria-label': `No vale: ${f.texto}, de ${f.nombre}`, onclick: () => votar(f) }, 'No vale'));
    }) : [el('li', { clase: 'nadie' }, 'Nadie llenó esta columna.')]));
    if (foco) $(`[data-de="${foco}"]`)?.focus();
    $('#pasar').hidden = !e.yo.revisa;
    $('#anterior').hidden = e.columna === 0;
    $('#siguiente').textContent = e.columna + 1 < e.columnas.length ? `Seguir con ${e.columnas[e.columna + 1]}` : 'Sumar los puntos';
    if (antes?.columna !== e.columna) $('#revision').scrollTop = 0;
  },
  puntos(antes) {
    const yo = e.posiciones.find((p) => p.yo);
    const primeros = e.posiciones.filter((p) => p.puesto === 1);
    const final = e.estado === 'final';
    $('#puntos-titulo').textContent = !final ? `Vas de ${yo.puesto}.º con ${miles(yo.puntos)} puntos`
      : yo.puesto === 1 ? (primeros.length > 1 ? '¡Empataste en el primer lugar!' : '¡Ganaste la partida!')
        : `${primeros.length > 1 ? 'Empataron' : 'Ganó'} ${lista(primeros.map((p) => p.nombre))}. Quedaste de ${yo.puesto}.º`;
    if (antes?.estado !== e.estado) $('#mi-podio').replaceChildren(...(final ? [podio(e.posiciones)] : []));
    $('#posiciones').replaceChildren(...e.posiciones.map((p) => el('li', { clase: p.yo ? 'yo' : '' },
      p.puesto <= 3 ? ficha(String(p.puesto), [0, 1, 3][p.puesto - 1]) : el('b', {}, String(p.puesto)), el('span', { clase: 'quien' }, p.nombre), el('span', {}, `+${miles(p.ultima)}`), el('b', {}, miles(p.puntos)))));
  },
};

function pintar(antes) {
  $('#entrada').hidden = true;
  $('#corte').hidden = true;
  $('#mesa').hidden = false;
  $('#mesa').dataset.estado = e.estado;
  $('#mesa').dataset.papel = e.yo.papel;
  $('#yo').textContent = e.yo.nombre;
  $('#ronda').textContent = e.ronda ? `Ronda ${e.ronda} de ${e.rondas}` : '';
  const ver = SECCION[e.estado];
  for (const id of new Set(Object.values(SECCION))) $(`#${id}`).hidden = id !== ver;
  if (ver !== 'turno') ruleta.parar();
  if (ver !== 'escribir') reloj.quitar();
  const freno = $('#frenazo');
  if (e.estado === 'stop' && freno.hidden) {
    const mio = e.corte.motivo === 'jugador' && e.corte.nombre === e.yo.nombre;
    freno.replaceChildren(senal(), el('p', {}, mio ? '¡Lo cantaste tú!' : e.corte.motivo === 'jugador' ? `Lo cantó ${e.corte.nombre}` : e.corte.motivo === 'tiempo' ? 'Se acabó el tiempo' : 'El host paró la ronda'));
  }
  freno.hidden = e.estado !== 'stop';
  if (ver === 'escribir' && !e.yo.juega) return;
  pintores[ver](antes);
}

async function votar(f) {
  try { await accion('votar', { columna: e.columna, id: f.id, anula: !f.anulada }); } catch (error) { avisar(error.message); }
}
async function pasar(columna) {
  try { await (columna < e.columnas.length ? accion('mirar', { columna }) : accion('cerrar')); } catch (error) { avisar(error.message); }
}
$('#siguiente').addEventListener('click', () => pasar(e.columna + 1));
$('#anterior').addEventListener('click', () => pasar(e.columna - 1));

function novedades(antes) {
  if (e.estado === 'stop' && antes?.estado === 'escribir') {
    mandarHoja().catch(() => {});
    document.activeElement?.blur();
  }
  if (!antes || antes.estado === e.estado) {
    if (antes && e.estado === 'escribir' && e.enGracia && !antes.enGracia) { sonido.golpe(); vibrar([80, 50, 80]); }
    return;
  }
  luces.modo({ turno: 'corre', letra: 'corre', stop: 'tension', final: 'fiesta' }[e.estado] ?? 'calma');
  if (e.estado === 'turno' && e.yo.turno) { sonido.entra(); vibrar([60, 40, 60]); }
  if (e.estado === 'letra') vibrar(30);
  if (e.estado === 'stop') { sonido.frenazo(); vibrar([250]); }
  if (e.estado === 'final' && e.posiciones.find((p) => p.yo)?.puesto === 1) { celebrar({ papeles: 110, cohetes: 5 }); sonido.fanfarria(); vibrar([60, 40, 60, 40, 200]); }
}

// -- Conexión ----------------------------------------------------------------

function conectar() {
  canal?.close();
  canal = new EventSource(`/eventos?clave=${encodeURIComponent(memoria.clave)}`);
  canal.addEventListener('estado', (ev) => {
    const antes = e;
    e = JSON.parse(ev.data);
    pintar(antes);
    novedades(antes);
  });
  canal.addEventListener('fuera', () => mostrarEntrada('El host reinició la mesa o tu hoja pasó a otro aparato. Entra de nuevo.'));
  canal.addEventListener('error', () => {
    if (e) $('#corte').hidden = false;
    if (canal?.readyState === EventSource.CLOSED) setTimeout(() => { if (memoria.clave && canal?.readyState === EventSource.CLOSED) conectar(); }, 2000);
  });
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (memoria.clave) conectar();
  despertar();
});

if (memoria.clave) conectar();
else mostrarEntrada();
