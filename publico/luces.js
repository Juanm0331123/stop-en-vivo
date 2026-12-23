import { el } from '/comun.js';

const COLORES = ['#5b93f0', '#ff6a5e', '#ffe9c2', '#4fce93', '#ffb03b'];
const SVG = 'http://www.w3.org/2000/svg';
const nodo = (etiqueta, atributos) => {
  const n = document.createElementNS(SVG, etiqueta);
  for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, v);
  return n;
};

// Extensión de luces: el modo cambia con el juego (calma, corre, tension, fiesta).
export class Luces {
  constructor(caja) {
    this.caja = caja;
    caja.classList.add('luces');
    caja.setAttribute('aria-hidden', 'true');
    this.modo('calma');
    new ResizeObserver(() => this.colgar()).observe(caja);
  }

  modo(cual) { this.caja.dataset.modo = cual; }

  colgar() {
    const { width: w, height: h } = this.caja.getBoundingClientRect();
    if (!w || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    const tramos = Math.max(3, Math.round(w / (h * 6.5)));
    const largo = w / tramos;
    const cae = h * .52;
    const y = (x) => { const t = (x % largo) / largo; return 4 * cae * t * (1 - t); };
    const dibujo = nodo('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h });
    let cable = 'M0 0';
    for (let i = 0; i < tramos; i++) cable += ` Q${(i + .5) * largo} ${cae * 2} ${(i + 1) * largo} 0`;
    const tintes = nodo('defs', {});
    COLORES.forEach((color, i) => {
      const tinte = nodo('radialGradient', { id: `halo-${i}` });
      tinte.append(nodo('stop', { offset: 0, 'stop-color': color, 'stop-opacity': .75 }), nodo('stop', { offset: .35, 'stop-color': color, 'stop-opacity': .28 }), nodo('stop', { offset: 1, 'stop-color': color, 'stop-opacity': 0 }));
      tintes.append(tinte);
    });
    dibujo.append(tintes, nodo('path', { d: cable, class: 'cable' }));
    const cuantas = tramos * 5;
    const r = h * .115;
    for (let i = 0; i < cuantas; i++) {
      const x = (i + .5) * (w / cuantas);
      const alto = y(x);
      const luz = nodo('g', { class: 'foco', transform: `translate(${x.toFixed(1)} ${alto.toFixed(1)})` });
      luz.style.color = COLORES[i % 5];
      luz.style.setProperty('--i', i);
      luz.style.setProperty('--azar', (Math.random() * 4).toFixed(2));
      luz.append(
        nodo('circle', { cy: r * 2.1, r: r * 6, class: 'halo', fill: `url(#halo-${i % 5})` }),
        nodo('path', { d: `M0 ${r * .8}C${r * 1.5} ${r * 1.4} ${r * 1.1} ${r * 3.4} 0 ${r * 3.9}C${-r * 1.1} ${r * 3.4} ${-r * 1.5} ${r * 1.4} 0 ${r * .8}`, class: 'bombillo' }),
        nodo('rect', { x: -r * .5, y: -r * .1, width: r, height: r * 1.1, rx: r * .2, class: 'casquillo' }),
      );
      dibujo.append(luz);
    }
    this.caja.replaceChildren(dibujo);
  }
}

export function telon(arriba, titulo, dibujo) {
  document.querySelector('.telon')?.remove();
  const nodoTelon = el('div', { clase: 'telon', 'aria-hidden': 'true' },
    el('div', { clase: 'telon-hoja' }), el('div', { clase: 'telon-hoja' }),
    el('div', { clase: 'telon-texto' }, dibujo, el('p', {}, arriba), el('strong', {}, titulo)));
  document.body.append(nodoTelon);
  setTimeout(() => nodoTelon.remove(), 2900);
}
