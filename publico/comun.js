export const $ = (selector, raiz = document) => raiz.querySelector(selector);
export const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export const miles = (n) => n.toLocaleString('es-CO', { useGrouping: 'always' });
export const lista = (nombres) => new Intl.ListFormat('es').format(nombres);
export const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === false || valor == null) continue;
    if (clave.startsWith('on')) nodo.addEventListener(clave.slice(2), valor);
    else if (clave === 'clase') nodo.className = valor;
    else nodo.setAttribute(clave, valor === true ? '' : valor);
  }
  nodo.append(...hijos.flat().filter((h) => h != null && h !== false));
  return nodo;
}

function svg(etiqueta, atributos, ...hijos) {
  const nodo = document.createElementNS('http://www.w3.org/2000/svg', etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) nodo.setAttribute(clave, valor);
  nodo.append(...hijos);
  return nodo;
}

const octagono = (lado, borde) => {
  const a = borde, b = lado - borde, c = borde + (lado - 2 * borde) * .2929, d = lado - c;
  return [[c, a], [d, a], [b, c], [b, d], [d, b], [c, b], [a, d], [a, c]].map((p) => p.map((n) => n.toFixed(2)).join()).join(' ');
};
let serie = 0;
const degradado = (id, colores, x2 = 1, y2 = 1) => svg('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, ...colores.map((c, i) => svg('stop', { offset: i / (colores.length - 1), 'stop-color': c })));

// La señal de tránsito, en lámina esmaltada: canto, aro blanco, fondo rojo, tornillos y un reflejo.
export function senal(texto = 'STOP') {
  const id = `s${serie += 1}`;
  const letra = svg('text', { x: 50, y: 51.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', ...(texto === 'STOP' && { textLength: 68, lengthAdjust: 'spacingAndGlyphs' }) });
  letra.textContent = texto;
  return svg('svg', { viewBox: '0 0 100 100', class: 'senal', 'aria-hidden': 'true' },
    svg('defs', {}, degradado(`${id}c`, ['#ff8d86', '#a3141d', '#4f060b']), degradado(`${id}a`, ['#ffffff', '#f3e9da', '#c9b79d']), degradado(`${id}f`, ['#ee4147', '#c8202a', '#990f18'], .6),
      svg('clipPath', { id: `${id}r` }, svg('polygon', { points: octagono(100, 7) }))),
    svg('polygon', { points: octagono(100, 0), fill: `url(#${id}c)` }), svg('polygon', { points: octagono(100, 2), fill: `url(#${id}a)` }),
    svg('polygon', { points: octagono(100, 7), fill: `url(#${id}f)` }), letra,
    svg('g', { 'clip-path': `url(#${id}r)` }, svg('path', { d: 'M-10 62 66 -8H20L-10 22Z', fill: '#fff', opacity: .13 }), svg('path', { d: 'M-10 78 82 -8h-9L-10 70Z', fill: '#fff', opacity: .1 })),
    ...(texto === 'STOP' ? [17, 83].map((y) => svg('g', {}, svg('circle', { cx: 50, cy: y, r: 2.5, fill: '#7a0c13' }), svg('circle', { cx: 49.5, cy: y - .5, r: 1.9, fill: '#e9dccb' }))) : []));
}

// Ficha esmaltada con borde de latón; el color es el mismo que tiene la letra en la ruleta.
export const ficha = (texto, tinte = 0, clase = '') => el('span', { clase: `ficha ${clase}`, 'data-c': tinte }, el('b', {}, texto));

// Aro de bombillos: se apagan uno a uno mientras corre el tiempo.
export class Aro {
  constructor(caja, { bombillos = 48, alSegundo = () => {} } = {}) {
    const id = `aro${serie += 1}`;
    this.alSegundo = alSegundo;
    this.caja = caja;
    this.numero = el('b', { clase: 'aro-numero' });
    this.luces = Array.from({ length: bombillos }, (_, i) => {
      const a = ((i + .5) / bombillos) * Math.PI * 2 - Math.PI / 2;
      const x = 50 + Math.cos(a) * 45.2, y = 50 + Math.sin(a) * 45.2;
      const r = Math.min(1.75, 95 / bombillos);
      const foco = svg('g', { class: 'bombilla' }, svg('circle', { cx: x, cy: y, r: r * 3.1, class: 'resplandor' }), svg('circle', { cx: x, cy: y, r, class: 'vidrio' }));
      foco.style.setProperty('--i', i);
      return foco;
    });
    caja.classList.add('aro');
    caja.prepend(svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' },
      svg('defs', {}, degradado(`${id}l`, ['#fff0bf', '#e3b45c', '#94641d', '#ffe7a6', '#7d5215']),
        svg('radialGradient', { id: 'resplandor' }, svg('stop', { offset: 0, 'stop-color': '#ffd98a', 'stop-opacity': .85 }), svg('stop', { offset: 1, 'stop-color': '#ff9d2e', 'stop-opacity': 0 })),
        svg('radialGradient', { id: 'resplandor-rojo' }, svg('stop', { offset: 0, 'stop-color': '#ff6a5e', 'stop-opacity': .95 }), svg('stop', { offset: 1, 'stop-color': '#c8202a', 'stop-opacity': 0 }))),
      svg('circle', { cx: 50, cy: 50, r: 45.2, fill: 'none', stroke: `url(#${id}l)`, 'stroke-width': 8.6 }), svg('circle', { cx: 50, cy: 50, r: 45.2, fill: 'none', stroke: '#4a090e', 'stroke-width': 6.4 }), ...this.luces));
    caja.append(this.numero);
  }

  poner(quedan, total) {
    this.quitar();
    this.caja.classList.toggle('libre', quedan == null);
    this.caja.classList.remove('apura');
    if (quedan == null) {
      this.numero.textContent = '';
      this.luces.forEach((l) => l.classList.remove('apagada'));
      return;
    }
    this.fin = performance.now() + quedan;
    this.total = Math.max(total, quedan);
    this.visto = null;
    this.pulso = setInterval(() => this.pintar(), 100);
    this.pintar();
  }

  pintar() {
    const falta = Math.max(0, this.fin - performance.now());
    const segundos = Math.ceil(falta / 1000);
    const vivas = Math.ceil((falta / this.total) * this.luces.length);
    this.luces.forEach((l, i) => l.classList.toggle('apagada', i >= vivas));
    if (segundos === this.visto) return;
    const primera = this.visto === null;
    this.visto = segundos;
    this.numero.textContent = segundos >= 100 ? `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}` : segundos;
    this.caja.classList.toggle('largo', segundos >= 100);
    this.caja.classList.toggle('apura', segundos <= 10);
    if (!primera) this.alSegundo(segundos);
    if (!falta) this.quitar();
  }

  quitar() { clearInterval(this.pulso); }
}

export async function pedir(ruta, datos = {}) {
  let respuesta;
  try {
    respuesta = await fetch(ruta, { method: 'POST', headers: { 'content-type': 'application/json', 'x-stop': '1' }, body: JSON.stringify(datos) });
  } catch {
    throw new Error('No hay conexión con el PC del juego. Revisa que sigas en la misma red.');
  }
  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw Object.assign(new Error(cuerpo.error ?? 'No se pudo. Intenta otra vez.'), { codigo: respuesta.status });
  return cuerpo;
}

const PAPELES = ['#f8dcd9', '#d3e6ef', '#d5ebda', '#f7e7b3', '#e5dbf1', '#e3b45c', '#c2272d'];
const CHISPAS = ['#7fb0ff', '#ff7d70', '#fff0cf', '#63e0a5', '#ffc152'];

export function celebrar({ papeles = 170, cohetes = 0, alEstallar = () => {} } = {}) {
  if (sinMovimiento()) return;
  document.querySelector('.confeti')?.remove();
  const lienzo = el('canvas', { clase: 'confeti', 'aria-hidden': 'true' });
  document.body.append(lienzo);
  const escala = Math.min(devicePixelRatio, 2);
  const ancho = lienzo.width = innerWidth * escala;
  const alto = lienzo.height = innerHeight * escala;
  const c = lienzo.getContext('2d');
  const hojas = Array.from({ length: papeles }, (_, i) => ({
    x: Math.random() * ancho, y: -Math.random() * alto * .8 - 20, lado: (6 + Math.random() * 9) * escala,
    cae: (.17 + Math.random() * .2) * alto, vaiven: Math.random() * 6, giro: Math.random() * 6, gira: 2 + Math.random() * 5, color: PAPELES[i % PAPELES.length],
  }));
  const pendientes = Array.from({ length: cohetes }, (_, i) => ({
    sale: .15 + i * .55 + Math.random() * .2, x: (.12 + Math.random() * .76) * ancho, y: (.12 + Math.random() * .3) * alto, color: CHISPAS[i % CHISPAS.length],
  }));
  let subiendo = [];
  let chispas = [];
  const inicio = performance.now();
  let antes = inicio;

  const cuadro = (ahora) => {
    if (!lienzo.isConnected) return;
    const dt = Math.min(.05, (ahora - antes) / 1000);
    const t = (ahora - inicio) / 1000;
    antes = ahora;
    c.clearRect(0, 0, ancho, alto);

    while (pendientes.length && pendientes[0].sale < t) subiendo.push({ ...pendientes.shift(), nace: t });
    c.globalCompositeOperation = 'lighter';
    subiendo = subiendo.filter((q) => {
      const k = (t - q.nace) / .5;
      if (k >= 1) {
        alEstallar();
        for (let i = 0; i < 64; i++) {
          const a = (i / 64) * Math.PI * 2 + Math.random() * .1;
          const v = (i % 2 ? .3 : .19) * alto * (.85 + Math.random() * .3);
          chispas.push({ x: q.x, y: q.y, px: q.x, py: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 1, gasta: .55 + Math.random() * .35, color: i % 5 ? q.color : '#fff6dd' });
        }
        return false;
      }
      const y = alto + (q.y - alto) * (1 - (1 - k) ** 2);
      c.strokeStyle = '#ffe2a0';
      c.globalAlpha = .8;
      c.lineWidth = 2.5 * escala;
      c.beginPath();
      c.moveTo(q.x, y);
      c.lineTo(q.x, y + alto * .05 * (1 - k));
      c.stroke();
      return true;
    });
    chispas = chispas.filter((p) => {
      p.vida -= p.gasta * dt;
      if (p.vida <= 0) return false;
      p.px = p.x; p.py = p.y;
      p.vx *= 1 - 1.9 * dt; p.vy = p.vy * (1 - 1.9 * dt) + alto * .13 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      c.globalAlpha = Math.min(1, p.vida * 1.6);
      c.strokeStyle = p.color;
      c.lineWidth = (1 + p.vida * 2.2) * escala;
      c.beginPath();
      c.moveTo(p.px - (p.x - p.px) * 2, p.py - (p.y - p.py) * 2);
      c.lineTo(p.x, p.y);
      c.stroke();
      return true;
    });
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;

    let vivos = 0;
    for (const p of hojas) {
      p.y += p.cae * dt;
      p.giro += p.gira * dt;
      if (p.y > alto + 30) continue;
      vivos += 1;
      c.save();
      c.translate(p.x + Math.sin(p.giro * .6 + p.vaiven) * 22 * escala, p.y);
      c.rotate(p.giro * .5);
      c.scale(1, Math.cos(p.giro));
      c.fillStyle = p.color;
      c.fillRect(-p.lado / 2, -p.lado * .35, p.lado, p.lado * .7);
      c.restore();
    }
    if ((vivos || chispas.length || subiendo.length || pendientes.length) && t < 12) requestAnimationFrame(cuadro);
    else lienzo.remove();
  };
  requestAnimationFrame(cuadro);
}

// Las palabras repetidas se resaltan con el mismo color, como con un marcador.
export function marcadores(filas) {
  const grupos = [...new Set(filas.map((f) => f.grupo).filter(Boolean))];
  return (f) => (f.grupo ? grupos.indexOf(f.grupo) % 5 : null);
}

export const MOTIVOS = { unica: 'Única', repetida: 'Repetida', vacia: 'Vacía', letra: 'Otra letra', anulada: 'Anulada por votos', host: 'Decidió el host' };

export function podio(posiciones) {
  const puestos = [1, 2, 3].map((n) => posiciones.filter((p) => p.puesto === n));
  return el('ol', { clase: 'podio' }, puestos.map((gente, i) => gente.length > 0 && el('li', { clase: `puesto-${i + 1}` },
    el('div', { clase: 'podio-gente' }, el('strong', {}, lista(gente.map((p) => p.nombre))), el('span', {}, `${miles(gente[0].puntos)} puntos`)),
    el('div', { clase: 'podio-bloque' }, ficha(String(i + 1), [0, 1, 3][i])))));
}
