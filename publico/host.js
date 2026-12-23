import { $, $$, Aro, MOTIVOS, celebrar, el, ficha, lista, marcadores, miles, pedir, plural, podio, senal } from '/comun.js';
import { Luces, telon } from '/luces.js';
import { Ruleta } from '/ruleta.js';
import { Sonido } from '/sonido.js';

const sonido = new Sonido(JSON.parse(localStorage.getItem('stop-sonido') ?? '{}'));
let catalogo = null;
let e = null;
let red = null;
let bandaHasta = null;

const reloj = new Aro($('#reloj'), {
  alSegundo(queda) {
    if (queda <= 10 && queda > 0) sonido.segundo(queda);
    if (queda === 30 && !e.enGracia) { sonido.ambiente('apura'); luces.modo('corre'); }
    if (queda === 10) luces.modo('tension');
    if (queda === 10 && !e.enGracia) sonido.decir('diez');
  },
});
const ruleta = new Ruleta($('#ruleta'), { alTic: (frenando) => sonido.tic(frenando) });
const adorno = new Ruleta($('#ruleta-sala'));
const luces = new Luces($('#luces'));

function mostrarBanda(texto) {
  clearTimeout(bandaHasta);
  $('#banda').textContent = texto;
  $('#banda').hidden = false;
  bandaHasta = setTimeout(() => { $('#banda').hidden = true; }, 4500);
}
const mandar = async (accion, datos) => {
  try { return await pedir(`/host/${accion}`, datos); } catch (error) { mostrarBanda(error.message); return null; }
};

$('#logo').append(senal());

// -- Sonido ------------------------------------------------------------------

for (const boton of $$('[data-ajuste]')) {
  const cual = boton.dataset.ajuste;
  boton.setAttribute('aria-pressed', sonido.activos[cual]);
  boton.addEventListener('click', () => {
    sonido.ajustar(cual, !sonido.activos[cual]);
    boton.setAttribute('aria-pressed', sonido.activos[cual]);
    localStorage.setItem('stop-sonido', JSON.stringify(sonido.activos));
  });
}
for (const evento of ['pointerdown', 'keydown']) addEventListener(evento, () => sonido.activar(), { capture: true });
addEventListener('click', () => { if (e?.estado === 'sala') sonido.decir('hola', .3); }, { once: true });

// -- Opciones ----------------------------------------------------------------

function opciones(caja, valores, alElegir) {
  caja.replaceChildren(...valores.map(([valor, texto]) =>
    el('button', { type: 'button', role: 'radio', 'data-valor': String(valor), onclick: () => alElegir(valor) }, texto)));
}
function elegir(caja, valor) {
  for (const b of caja.children) {
    const si = b.dataset.valor === String(valor);
    b.setAttribute('aria-checked', si);
    b.tabIndex = si ? 0 : -1;
  }
}
document.addEventListener('keydown', (ev) => {
  const salto = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
  if (!salto || ev.target.getAttribute?.('role') !== 'radio') return;
  ev.preventDefault();
  const hermanos = [...ev.target.parentElement.children];
  const otro = hermanos[(hermanos.indexOf(ev.target) + salto + hermanos.length) % hermanos.length];
  otro.focus();
  otro.click();
});

function prepararOpciones() {
  const configurar = (cual) => (valor) => mandar('configurar', { [cual]: valor });
  opciones($('#rondas'), catalogo.rondas.map((n) => [n, String(n)]), configurar('rondas'));
  opciones($('#tiempo'), catalogo.tiempos.map((s) => [s, s ? (s < 120 ? `${s} s` : `${s / 60} min`) : 'Sin límite']), configurar('tiempo'));
  opciones($('#gracia'), catalogo.gracias.map((s) => [s, s ? `${s} segundos más` : 'Paran todos']), configurar('gracia'));
  opciones($('#letras'), [[false, 'Las fáciles'], [true, 'Todas']], configurar('dificiles'));
}

// -- Sala --------------------------------------------------------------------

const sinHttp = (r) => r.url.replace(/^https?:\/\//, '');

function ayudaRed(r, varias) {
  if (r.internet) return 'Sirve desde cualquier lugar: apunta la cámara al código o abre la dirección.';
  if (r.wifi) return `Conéctate al ${r.nombre} y apunta la cámara al código.`;
  if (varias) return 'Apunta la cámara al código. Si no carga, prueba con la otra dirección.';
  return 'Conéctate a la misma red de este PC y apunta la cámara al código, o escribe la dirección en el navegador.';
}

function mensajeParaElChat() {
  const internet = e.redes.find((r) => r.internet);
  const cable = e.redes.filter((r) => !r.wifi && !r.internet);
  const wifi = e.redes.find((r) => r.wifi);
  return [
    'Vamos a jugar Stop: abre el enlace en tu celular o en tu computador.',
    internet && `Desde cualquier lugar: ${internet.url}`,
    ...cable.map((r, i) => `${i ? 'Si no carga, abre este' : 'Enlace'}: ${r.url}`),
    wifi && `${cable.length ? 'Si ninguno carga, conéctate' : 'Conéctate'} al ${wifi.nombre} y abre: ${wifi.url}`,
  ].filter(Boolean).join('\n');
}

function pintarRedes() {
  red = e.redes.find((r) => r.url === red?.url) ?? e.redes[0];
  $('#qr').hidden = !red;
  if (!red) {
    $('#ayuda-red').textContent = 'Este PC no está conectado a ninguna red. Conéctalo y recarga la página.';
    return;
  }
  const fuente = `/qr.svg?url=${encodeURIComponent(red.url)}`;
  if ($('#qr').getAttribute('src') !== fuente) $('#qr').src = fuente;
  const varias = e.redes.length > 1;
  $('#direccion').hidden = varias;
  $('#direccion').textContent = sinHttp(red);
  $('#ayuda-red').textContent = ayudaRed(red, varias);
  $('#redes').replaceChildren(...(varias ? e.redes : []).map((r) =>
    el('button', { type: 'button', 'aria-pressed': String(r === red), onclick: () => { red = r; pintarRedes(); } },
      el('span', {}, r.nombre), el('strong', {}, sinHttp(r)))));
}

function pintarSala(antes) {
  pintarRedes();
  adorno.poner(e.bolsa);
  adorno.girar('pasea');
  const total = e.jugadores.length;
  $('#t-gente').textContent = total ? plural(total, 'persona lista', 'personas listas') : 'Todavía no entra nadie';
  const habia = new Set((antes ?? e).jugadores.map((j) => j.id));
  $('#gente').classList.toggle('muchos', total > 12);
  $('#gente').replaceChildren(...e.jugadores.map((j, i) => el('li', { clase: [!j.conectado && 'ausente', !habia.has(j.id) && 'llega'].filter(Boolean).join(' '), 'data-papel': i % 5 },
    el('button', { type: 'button', title: `Opciones de ${j.nombre}`, onclick: () => abrirPersona(j) }, el('span', {}, j.nombre), (j.liberado || !j.conectado) && el('small', {}, j.liberado ? 'se pasa' : 'ausente')))));

  const propias = e.columnas.filter((c) => !catalogo.categorias.includes(c));
  $('#categorias').replaceChildren(...[...catalogo.categorias, ...propias].map((c) => {
    const puesta = e.columnas.includes(c);
    return el('button', { type: 'button', 'aria-pressed': String(puesta), onclick: () => cambiarColumna(c, !puesta) }, c);
  }));
  elegir($('#rondas'), e.rondas);
  elegir($('#tiempo'), e.tiempo);
  elegir($('#gracia'), e.gracia);
  elegir($('#letras'), e.dificiles);
  $('#empezar').disabled = total < 2;
  $('#empezar').textContent = total < 2 ? 'Faltan personas para empezar' : 'Empezar la partida';
}

async function cambiarColumna(nombre, poner) {
  const foco = document.activeElement?.closest('#categorias') ? nombre : null;
  // Las columnas conocidas guardan el orden de la hoja de siempre; las inventadas van al final.
  const orden = (c) => { const i = catalogo.categorias.indexOf(c); return i < 0 ? 99 : i; };
  const columnas = poner ? [...e.columnas, nombre].sort((a, b) => orden(a) - orden(b)) : e.columnas.filter((c) => c !== nombre);
  const quedo = await mandar('configurar', { columnas });
  if (foco) $$('#categorias button').find((b) => b.textContent === foco)?.focus();
  return quedo;
}
$('#otra-columna').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const campo = $('#columna-propia');
  const nombre = campo.value.trim();
  if (!nombre) return campo.focus();
  if (await cambiarColumna(nombre[0].toUpperCase() + nombre.slice(1), true)) campo.value = '';
  campo.focus();
});

// -- Letra y hojas -----------------------------------------------------------

// La letra lleva el mismo esmalte que tiene su casilla en la ruleta.
const fichaDe = (letra, clase) => ficha(letra, e.bolsa.indexOf(letra) % 5, clase);

function mostrarLetra() {
  $('#escena').dataset.ver = 'letra';
  $('#letra').replaceChildren(fichaDe(e.letra));
  $('#quien').textContent = `¡Con la ${e.letra}!`;
  pintarAbecedario();
}

function pintarAbecedario() {
  const girando = $('#escena').dataset.ver === 'ruleta';
  $('#abecedario').replaceChildren(...e.bolsa.map((l) => {
    const salio = e.usadas.includes(l) && !(girando && l === e.letra);
    return el('li', { 'aria-label': salio ? `${l}, ya salió` : l }, fichaDe(l, !salio ? 'apagada' : l === e.letra ? 'actual' : ''));
  }));
}

function pintarEscena(antes) {
  const { estado } = e;
  const cambia = antes?.estado !== estado;
  ruleta.poner(e.bolsa);
  if (estado === 'turno') {
    $('#escena').dataset.ver = 'ruleta';
    ruleta.girar();
    $('#quien').textContent = e.turno ? `${e.turno} frena la ruleta` : '¿Quién frena la ruleta?';
  }
  if (estado === 'letra' && cambia) {
    $('#escena').dataset.ver = 'ruleta';
    $('#quien').textContent = '¿Dónde caerá?';
    ruleta.frenar(e.letra, e.frenada, () => {
      if (e.estado !== 'letra') return;
      mostrarLetra();
      sonido.golpe();
      sonido.decir(`letra-${e.letra === 'Ñ' ? 'nn' : e.letra.toLowerCase()}`, .35);
      luces.modo('fiesta');
    });
  }
  if (estado === 'escribir') {
    if ($('#escena').dataset.ver !== 'hojas') $('#letra').replaceChildren(fichaDe(e.letra));
    $('#escena').dataset.ver = 'hojas';
    ruleta.parar();
    $('#quien').textContent = e.enGracia ? `${e.corte.nombre} cantó stop: últimos segundos` : `Todo con ${e.letra}`;
    if (cambia || antes.enGracia !== e.enGracia || Math.abs((reloj.fin ?? 0) - performance.now() - e.quedan) > 1500) {
      reloj.poner(e.quedan, (e.enGracia ? e.gracia : e.tiempo) * 1000);
    }
  } else reloj.quitar();
  pintarAbecedario();
  const juegan = e.jugadores.filter((j) => j.juega);
  const listas = juegan.filter((j) => j.llenas === e.columnas.length).length;
  $('#t-avance').textContent = estado === 'escribir' ? `${listas} de ${plural(juegan.length, 'hoja completa', 'hojas completas')}` : plural(juegan.length, 'persona juega', 'personas juegan');
  const antesLlenas = new Map(antes?.jugadores.map((j) => [j.id, j.llenas]));
  $('#avance').replaceChildren(...juegan.map((j) => el('li', { clase: [!j.conectado && 'ausente', j.llenas === e.columnas.length && 'completa'].filter(Boolean).join(' ') },
    el('span', {}, j.nombre),
    el('span', { clase: 'casillas', role: 'img', 'aria-label': `${j.llenas} de ${e.columnas.length}` }, e.columnas.map((_, i) => el('i', { clase: i < j.llenas ? 'llena' : '', style: i < (antesLlenas.get(j.id) ?? 0) ? 'animation: none' : false }))))));
  $('#parar-letra').hidden = estado !== 'turno';
  $('#parar').hidden = estado === 'turno';
  $('#parar').disabled = estado !== 'escribir';
  $('#cambiar-letra').hidden = estado === 'turno';
  $('#cambiar-letra').disabled = estado !== 'escribir';
  $('#pie-ayuda').textContent = estado === 'turno' ? 'Si nadie la frena, la ruleta para sola en unos segundos.' : e.gracia ? 'Quien llene toda la hoja canta stop y los demás tienen 10 segundos más.' : 'Quien llene toda la hoja canta stop y paran todos.';
}

// -- Revisión ----------------------------------------------------------------

function respuesta(f, abierta, color) {
  const contenido = f.texto
    ? el('span', { clase: `texto ${f.puntos ? (color != null ? 'resaltado' : '') : 'tachado'}`, 'data-m': color }, f.texto)
    : el('span', { clase: 'vacia' }, 'Vacía');
  const nota = el('span', { clase: abierta ? 'moneda' : 'nota', 'data-p': f.puntos }, String(f.puntos));
  if (!abierta) return el('div', { clase: 'resp', title: f.texto }, contenido, nota);
  return el('button', { clase: 'resp', type: 'button', title: `Corregir los puntos de ${f.nombre}`, onclick: () => corregir(f) },
    contenido, f.votos > 0 && el('span', { clase: 'contra' }, `${f.votos} en contra`), nota);
}

function pintarRevision(antes) {
  const recien = antes?.estado !== 'revision' || antes.columna !== e.columna;
  const abierta = e.columnas[e.columna];
  $('#ficha-revision').replaceChildren(fichaDe(e.letra));
  $('#t-revision').textContent = `${abierta} con ${e.letra}`;
  $('#ayuda-revision').textContent = `Columna ${e.columna + 1} de ${e.columnas.length}. En su hoja, cada quien marca «No vale» en las dudosas.`;
  const foco = document.activeElement?.closest('#tabla') ? document.activeElement.title : null;
  const arriba = $('#tabla').scrollTop;
  const colores = e.tabla.map(marcadores);
  const cabeza = (c, i) => el('th', { scope: 'col', lang: 'es', 'data-c': i === e.columna && i % 5, clase: i === e.columna ? 'abierta' : 'cerrada' },
    i < e.columna ? el('button', { type: 'button', title: `Volver a ${c}`, onclick: () => mandar('mirar', { columna: i }) }, c) : c);
  const celda = (n) => (_, c) => (c > e.columna ? el('td', { clase: 'tapada' }) : el('td', { clase: c === e.columna ? 'abierta' : '' }, respuesta(e.tabla[c][n], c === e.columna, colores[c](e.tabla[c][n]))));
  $('#tabla').classList.toggle('recien', recien);
  $('#tabla').classList.toggle('muchas', e.tabla[0].length > 12);
  $('#tabla').replaceChildren(el('table', {},
    el('colgroup', {}, el('col', { style: 'width: 10rem' }), e.columnas.map((_, c) => el('col', { style: c === e.columna ? 'width: 23%' : '' })), el('col', { style: 'width: 4.4rem' })),
    el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Quién'), e.columnas.map(cabeza), el('th', { scope: 'col', clase: 'total' }, 'Total'))),
    el('tbody', {}, e.tabla[e.columna].map((f, n) => el('tr', { style: `--f: ${n}` },
      el('th', { scope: 'row' }, el('div', { clase: 'quien-es' }, f.nombre)), e.columnas.map(celda(n)),
      el('td', { clase: 'total' }, miles(e.tabla.reduce((s, col) => s + col[n].puntos, 0))))))));
  if (foco) $$('#tabla button').find((b) => b.title === foco)?.focus();
  $('#tabla').scrollTop = arriba;
  const falta = e.columnas[e.columna + 1];
  $('#siguiente').textContent = falta ? `Seguir con ${falta}` : 'Sumar los puntos';
  $('#anterior').disabled = e.columna === 0;
}

async function corregir(f) {
  const columna = e.columna;
  const que = await preguntar({
    titulo: f.texto || 'Sin respuesta', enFila: true,
    texto: `Respuesta de ${f.nombre}. ${MOTIVOS[f.motivo]}: ${f.puntos} puntos. ¿Cuánto vale?`,
    botones: [['0', 'No vale'], ['50', 'Repetida, 50'], ['100', 'Vale 100'], f.motivo === 'host' && ['auto', 'Cuenta automática']],
  });
  if (que && e.estado === 'revision' && e.columna === columna) mandar('fallar', { id: f.id, puntos: que === 'auto' ? null : Number(que) });
}

// -- Puntos y final ----------------------------------------------------------

const enMedalla = (puesto) => (puesto <= 3 ? ficha(String(puesto), [0, 1, 3][puesto - 1]) : String(puesto));

function pintarPuntos(antes) {
  const ultima = e.ronda >= e.rondas;
  $('#t-puntos').textContent = `Así va la partida: ronda ${e.ronda} de ${e.rondas}`;
  const rondas = Array.from({ length: e.ronda }, (_, i) => i);
  $('#posiciones').classList.toggle('recien', antes?.estado !== 'puntos');
  $('#posiciones').classList.toggle('muchas', e.posiciones.length > 12);
  $('#posiciones').replaceChildren(el('table', {},
    el('colgroup', {}, el('col', { style: 'width: 4.6rem' }), el('col', { style: 'width: 28%' }), rondas.map(() => el('col', {})), el('col', { style: 'width: 9rem' })),
    el('thead', {}, el('tr', {}, el('th', { scope: 'col', clase: 'puesto' }, 'Puesto'), el('th', { scope: 'col' }, 'Nombre'),
      rondas.map((r) => el('th', { scope: 'col', clase: 'numero' }, `Ronda ${r + 1}`)), el('th', { scope: 'col', clase: 'total' }, 'Total'))),
    el('tbody', {}, e.posiciones.map((p, n) => el('tr', { clase: p.puesto === 1 && p.puntos ? 'primero' : '', style: `--f: ${e.posiciones.length - 1 - n}` },
      el('td', { clase: 'puesto' }, enMedalla(p.puesto)), el('th', { scope: 'row' }, el('div', { clase: 'quien-es' }, p.nombre)),
      rondas.map((r) => el('td', { clase: `numero ${r === e.ronda - 1 ? 'actual' : ''}` }, miles(p.rondas[r] ?? 0))), el('td', { clase: 'total' }, miles(p.puntos)))))));
  $('#seguir').textContent = ultima ? 'Ver el podio' : `Ronda ${e.ronda + 1} de ${e.rondas}`;
  $('#terminar').hidden = ultima;
}

function pintarFinal(antes) {
  const primeros = e.posiciones.filter((p) => p.puesto === 1);
  $('#t-final').textContent = primeros.length > 1 ? `Empate entre ${lista(primeros.map((p) => p.nombre))}` : `Ganó ${primeros[0]?.nombre ?? 'nadie'}`;
  if (antes?.estado !== 'final') $('#podio').replaceChildren(podio(e.posiciones));
  $('#resto').replaceChildren(...e.posiciones.filter((p) => p.puesto > 3).map((p) => el('li', {}, `${p.puesto}. ${p.nombre} `, el('b', {}, miles(p.puntos)))));
}

// -- Todo junto --------------------------------------------------------------

const PANTALLA = { sala: 'sala', turno: 'escena', letra: 'escena', escribir: 'escena', stop: 'escena', revision: 'revision', puntos: 'puntos', final: 'final' };

function pintar(antes) {
  const ver = PANTALLA[e.estado];
  for (const id of new Set(Object.values(PANTALLA))) $(`#${id}`).hidden = id !== ver;
  $('#ronda').textContent = e.ronda ? `Ronda ${e.ronda} de ${e.rondas}` : '';
  document.body.dataset.ver = ver;
  if (ver !== 'escena') { ruleta.parar(); reloj.quitar(); }
  if (ver !== 'sala') adorno.parar();
  $('#frenazo').hidden = e.estado !== 'stop';
  if (e.estado === 'stop') {
    reloj.quitar();
    if (antes?.estado !== 'stop') {
      $('#frenazo').replaceChildren(senal(), el('p', {}, e.corte.motivo === 'jugador' ? `Lo cantó ${e.corte.nombre}` : e.corte.motivo === 'tiempo' ? 'Se acabó el tiempo' : 'El host paró la ronda'));
    }
    return;
  }
  ({ sala: pintarSala, escena: pintarEscena, revision: pintarRevision, puntos: pintarPuntos, final: pintarFinal })[ver](antes);
}

function novedades(antes) {
  if (!antes) return ambientar();
  if (e.estado === 'sala' && e.jugadores.length > antes.jugadores.length) sonido.entra();
  if (e.estado === 'escribir' && e.enGracia && !antes.enGracia) { sonido.golpe(); sonido.decir('gracia'); }
  if (e.estado === 'revision' && antes.estado === 'revision') {
    if (e.columna !== antes.columna) sonido.lapiz();
    else if (e.tabla[e.columna].some((f, i) => f.motivo === 'anulada' && antes.tabla[e.columna][i]?.motivo !== 'anulada')) sonido.tachar();
  }
  if (e.estado === antes.estado) return;
  ambientar();
  if (e.estado === 'turno') {
    const ultima = e.ronda === e.rondas && e.ronda > 1;
    if (e.ronda !== antes.ronda) {
      sonido.telon();
      telon(ultima ? 'Última ronda' : 'Empieza la', ultima ? '¡La que define!' : `Ronda ${e.ronda}`, senal());
    }
    sonido.decir(ultima ? 'ultima' : 'turno', 1.2);
  }
  if (e.estado === 'stop') { sonido.frenazo(); sonido.decir(e.corte.motivo === 'tiempo' ? 'tiempo' : 'stop', .55); }
  if (e.estado === 'revision') { sonido.lapiz(); if (antes.estado === 'stop') sonido.decir('revisar', .3, true); }
  if (e.estado === 'puntos') { sonido.tabla(Math.min(8, e.posiciones.length)); sonido.decir('puntos', 1); }
  if (e.estado === 'final') {
    const espera = sonido.fanfarria();
    luces.modo('fiesta');
    sonido.decir(e.posiciones.filter((p) => p.puesto === 1).length > 1 ? 'empate' : 'final', espera);
    celebrar({ papeles: 220, cohetes: 9, alEstallar: () => sonido.cohete() });
  }
}

function ambientar() {
  const apura = e.estado === 'escribir' && e.quedan != null && e.quedan < 30_000;
  luces.modo({ turno: 'corre', letra: 'corre', stop: 'tension', final: 'fiesta' }[e.estado] ?? 'calma');
  sonido.ambiente({ sala: 'sala', turno: 'silencio', letra: 'silencio', escribir: apura ? 'apura' : 'escribir', stop: 'silencio', revision: 'sala', puntos: 'sala', final: 'silencio' }[e.estado]);
}

// -- Diálogos ----------------------------------------------------------------

function preguntar({ titulo, texto, botones, enFila }) {
  const dialogo = $('#dialogo');
  $('#dialogo-cuerpo').replaceChildren(el('h2', {}, titulo), el('p', {}, texto),
    el('div', { clase: `dialogo-botones ${enFila ? 'fila' : ''}` }, botones.filter(Boolean).map(([valor, nombre, clase = '']) =>
      el('button', { clase: `boton ${clase}`, value: valor, autofocus: clase === 'principal' }, nombre))));
  dialogo.returnValue = '';
  if (!dialogo.open) dialogo.showModal();
  return new Promise((resolver) => dialogo.addEventListener('close', () => resolver(dialogo.returnValue), { once: true }));
}
$('#dialogo').addEventListener('click', (ev) => { if (ev.target === ev.currentTarget) ev.currentTarget.close(''); });

async function abrirPersona(j) {
  const que = await preguntar({
    titulo: j.nombre, texto: `Para seguir en otro aparato con la misma hoja, pásala y entra allá con el nombre ${j.nombre}.`,
    botones: [['', 'Volver'], ['pasar', j.liberado ? 'Ya no pasar' : 'Pasar a otro aparato'], ['quitar', 'Quitar de la mesa', 'peligro']],
  });
  if (que === 'quitar') mandar('quitar', { id: j.id });
  if (que === 'pasar') mandar('liberar', { id: j.id });
}

$('#reiniciar').addEventListener('click', async () => {
  const que = await preguntar({
    titulo: '¿Reiniciar todo?', texto: 'Salen todas las personas y se borran las hojas y los puntos. Cada quien tendrá que entrar de nuevo.',
    botones: [['', 'Volver'], ['si', 'Reiniciar todo', 'principal']],
  });
  if (que) mandar('reiniciar');
});
$('#terminar').addEventListener('click', async () => {
  const que = await preguntar({
    titulo: '¿Terminar la partida?', texto: `Van ${e.ronda} de ${e.rondas} rondas. Se muestra el podio con los puntos que hay.`,
    botones: [['', 'Volver'], ['si', 'Terminar la partida', 'principal']],
  });
  if (que) mandar('terminar');
});

// -- Botones y teclado -------------------------------------------------------

$('#empezar').addEventListener('click', () => mandar('empezar'));
$('#parar-letra').addEventListener('click', () => mandar('letra'));
$('#parar').addEventListener('click', () => mandar('parar'));
$('#cambiar-letra').addEventListener('click', () => mandar('cambiar-letra'));
$('#siguiente').addEventListener('click', () => (e.columna + 1 < e.columnas.length ? mandar('mirar', { columna: e.columna + 1 }) : mandar('cerrar')));
$('#anterior').addEventListener('click', () => mandar('mirar', { columna: e.columna - 1 }));
$('#seguir').addEventListener('click', () => mandar('seguir'));
$('#volver').addEventListener('click', () => mandar('volver'));
$('#otra').addEventListener('click', () => mandar('otra'));
$('#nueva').addEventListener('click', () => mandar('nueva'));
$('#copiar').addEventListener('click', async () => {
  let aviso = 'Copiado. Pégalo en el chat';
  try { await navigator.clipboard.writeText(mensajeParaElChat()); } catch { aviso = 'No se pudo copiar'; }
  $('#copiar').textContent = aviso;
  setTimeout(() => { $('#copiar').textContent = 'Copiar enlaces para el chat'; }, 3000);
});
$('#pantalla').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()));
document.addEventListener('fullscreenchange', () => { $('#pantalla').textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'; });

// La barra espaciadora hace lo que diga el botón principal, salvo parar la ronda: eso siempre es con un clic.
document.addEventListener('keydown', (ev) => {
  if (ev.code !== 'Space' || ev.repeat || !e || $('#dialogo').open || ev.target.closest('button, input')) return;
  ev.preventDefault();
  const boton = { turno: '#parar-letra', revision: '#siguiente', puntos: '#seguir' }[e.estado];
  if (boton) $(boton).click();
});

// -- Conexión ----------------------------------------------------------------

function conectar() {
  const canal = new EventSource('/host/eventos');
  canal.addEventListener('catalogo', (ev) => { catalogo = JSON.parse(ev.data); prepararOpciones(); });
  canal.addEventListener('estado', (ev) => {
    const antes = e;
    e = JSON.parse(ev.data);
    $('#corte').hidden = true;
    pintar(antes);
    novedades(antes);
  });
  canal.addEventListener('error', () => {
    $('#corte').hidden = false;
    if (canal.readyState === EventSource.CLOSED) setTimeout(conectar, 2000);
  });
}
conectar();
