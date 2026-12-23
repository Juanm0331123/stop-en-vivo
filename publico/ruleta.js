import { sinMovimiento } from '/comun.js';

// Los cinco esmaltes del juego, en el orden de las variables de base.css.
const ESMALTES = ['#c8202a', '#2f62b5', '#efe4d6', '#1f8a5b', '#e08a1e'];
const LATON = ['#fff0bf', '#e3b45c', '#94641d', '#e3b45c', '#ffe7a6', '#c08a34', '#7d5215', '#d9a94f', '#fff0bf'];
const BOMBILLOS = 32;
const VUELTA = Math.PI * 2;
const VELOCIDAD = { gira: 4.6, pasea: .22 };

// Ruleta de feria: gira hasta que alguien la frena y cae en la letra que ya sorteó el servidor.
export class Ruleta {
  constructor(lienzo, { alTic = () => {}, base = true } = {}) {
    Object.assign(this, { lienzo, c: lienzo.getContext('2d'), alTic, base, letras: [], angulo: Math.random() * VUELTA, golpe: 0, modo: 'quieta', gano: null });
    new ResizeObserver(() => this.medir()).observe(lienzo);
    Promise.all(['900 20px Besley', '850 20px Overpass'].map((f) => document.fonts.load(f))).then(() => this.medir());
  }

  poner(letras) {
    if (letras.join() === this.letras.join()) return;
    this.letras = letras;
    this.medir();
  }

  medir() {
    const { width, height } = this.lienzo.getBoundingClientRect();
    if (!width || !height || !this.letras.length) return;
    this.escala = Math.min(devicePixelRatio, 2);
    this.w = width;
    this.h = height;
    this.lienzo.width = width * this.escala;
    this.lienzo.height = height * this.escala;
    this.R = Math.min(width * .46, height * (this.base ? .44 : .452));
    this.rd = this.R * .865;
    this.x = width / 2;
    this.y = this.base ? this.R * 1.13 : height / 2 + this.R * .05;
    // Lo que no cambia se dibuja una vez: el marco detrás, el disco que rota y el cubo delante.
    this.marco = this.capa(width, height, (c) => this.pintarMarco(c));
    this.disco = this.capa(this.rd * 2, this.rd * 2, (c) => this.pintarDisco(c));
    this.cubo = this.capa(width, height, (c) => this.pintarCubo(c));
    this.halo = this.capa(this.R * .22, this.R * .22, (c) => {
      const r = this.R * .11;
      const luz = c.createRadialGradient(r, r, 0, r, r, r);
      luz.addColorStop(0, 'rgb(255 214 130 / .75)');
      luz.addColorStop(1, 'rgb(255 170 60 / 0)');
      c.fillStyle = luz;
      c.fillRect(0, 0, r * 2, r * 2);
    });
    this.pintar(performance.now());
  }

  capa(w, h, dibujar) {
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.ceil(w * this.escala);
    lienzo.height = Math.ceil(h * this.escala);
    const c = lienzo.getContext('2d');
    c.scale(this.escala, this.escala);
    dibujar(c);
    return lienzo;
  }

  metal(c) {
    const oro = c.createConicGradient(-.9, this.x, this.y);
    LATON.forEach((color, i) => oro.addColorStop(i / 8, color));
    return oro;
  }

  pintarMarco(c) {
    const { x, y, R, w, h } = this;
    const circulo = (r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, VUELTA); c.fill(); };
    const orilla = Math.min(y, w / 2, h - y);
    const brillo = c.createRadialGradient(x, y, R * .95, x, y, orilla);
    brillo.addColorStop(0, 'rgb(255 205 110 / .4)');
    brillo.addColorStop(1, 'rgb(255 205 110 / 0)');
    circulo(orilla, brillo);
    if (this.base) {
      for (const lado of [-1, 1]) {
        const pata = c.createLinearGradient(x + lado * R * .3, 0, x + lado * R * .62, 0);
        ['#7d5215', '#f3cf83', '#a87626'].forEach((color, i) => pata.addColorStop(i / 2, color));
        c.fillStyle = pata;
        c.beginPath();
        c.moveTo(x + lado * R * .16, y); c.lineTo(x + lado * R * .3, y); c.lineTo(x + lado * R * .72, h - R * .05); c.lineTo(x + lado * R * .54, h - R * .05);
        c.fill();
      }
      const zocalo = c.createLinearGradient(0, h - R * .085, 0, h);
      ['#fff0bf', '#e3b45c', '#7d5215'].forEach((color, i) => zocalo.addColorStop([0, .35, 1][i], color));
      c.fillStyle = zocalo;
      c.beginPath(); c.roundRect(x - R * .86, h - R * .085, R * 1.72, R * .075, R * .03); c.fill();
    }
    c.save();
    c.shadowColor = 'rgb(0 12 8 / .65)';
    c.shadowBlur = R * .14 * this.escala;
    c.shadowOffsetY = R * .05 * this.escala;
    circulo(R, '#7d5215');
    c.restore();
    circulo(R * .992, this.metal(c));
    circulo(R * .968, '#5c0b11');
    circulo(R * .888, this.metal(c));
  }

  pintarDisco(c) {
    const r = this.rd;
    const paso = VUELTA / this.letras.length;
    c.translate(r, r);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    this.letras.forEach((letra, i) => {
      const color = ESMALTES[i % 5];
      const claro = i % 5 === 2;
      c.save();
      c.rotate(i * paso);
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, r, -Math.PI / 2 - paso / 2, -Math.PI / 2 + paso / 2);
      c.closePath();
      c.fillStyle = color;
      c.fill();
      const luz = c.createRadialGradient(0, 0, r * .2, 0, 0, r);
      [['rgb(0 0 0 / .42)', 0], ['rgb(0 0 0 / .05)', .55], ['rgb(255 255 255 / .16)', .86], ['rgb(0 0 0 / .3)', 1]].forEach(([tono, donde]) => luz.addColorStop(donde, tono));
      c.fillStyle = luz;
      c.fill();
      const cuerpo = Math.min(r * .19, r * .79 * paso * .74);
      c.font = `900 ${cuerpo}px Besley`;
      if (!claro) { c.fillStyle = 'rgb(0 0 0 / .35)'; c.fillText(letra, 0, -r * .795 + cuerpo * .05); }
      c.fillStyle = claro ? '#06231b' : '#fffaf0';
      c.fillText(letra, 0, -r * .8);
      c.restore();
    });
    for (let i = 0; i < this.letras.length; i++) {
      c.save();
      c.rotate((i + .5) * paso);
      for (const [color, ancho] of [['#7d5215', .014], ['#f3cf83', .006]]) {
        c.strokeStyle = color;
        c.lineWidth = r * ancho;
        c.beginPath(); c.moveTo(0, -r * .3); c.lineTo(0, -r); c.stroke();
      }
      const perla = c.createRadialGradient(-r * .008, -r * .955, 0, 0, -r * .945, r * .026);
      ['#fffbe9', '#e3b45c', '#6d470f'].forEach((color, k) => perla.addColorStop([0, .45, 1][k], color));
      c.fillStyle = perla;
      c.beginPath(); c.arc(0, -r * .945, r * .024, 0, VUELTA); c.fill();
      c.restore();
    }
  }

  // Al centro va la señal: es la que manda a frenar.
  pintarCubo(c) {
    const { x, y, R, rd } = this;
    const lados = (r) => { c.beginPath(); for (let i = 0; i < 8; i++) c.lineTo(x + Math.cos((i + .5) * VUELTA / 8) * r, y + Math.sin((i + .5) * VUELTA / 8) * r); c.closePath(); };
    const vidrio = c.createLinearGradient(x - R * .6, y - R * .8, x + R * .2, y + R * .3);
    vidrio.addColorStop(0, 'rgb(255 255 255 / .2)');
    vidrio.addColorStop(1, 'rgb(255 255 255 / 0)');
    c.fillStyle = vidrio;
    c.beginPath(); c.arc(x, y, rd, Math.PI * .86, Math.PI * 1.75); c.quadraticCurveTo(x - R * .1, y - R * .3, x - rd * .9, y + rd * .42); c.fill();
    c.save();
    c.shadowColor = 'rgb(0 0 0 / .55)';
    c.shadowBlur = R * .07 * this.escala;
    c.shadowOffsetY = R * .025 * this.escala;
    c.fillStyle = this.metal(c);
    lados(R * .335); c.fill();
    c.restore();
    c.fillStyle = '#fffaf0';
    lados(R * .295); c.fill();
    const rojo = c.createLinearGradient(x - R * .2, y - R * .28, x + R * .14, y + R * .28);
    ['#ef4a4f', '#c8202a', '#8a0f16'].forEach((color, i) => rojo.addColorStop(i / 2, color));
    c.fillStyle = rojo;
    lados(R * .268); c.fill();
    c.fillStyle = '#fff';
    c.font = `850 ${R * .168}px Overpass`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('STOP', x, y + R * .014);
  }

  // «gira» es la ruleta en juego; «pasea», la vuelta lenta de la sala.
  girar(modo = 'gira') {
    if (this.modo === modo) return;
    this.modo = modo;
    this.gano = null;
    this.despertar();
  }

  // Frena desde la velocidad que lleva y cae dentro de la casilla de la letra.
  frenar(letra, dura, alLlegar = () => {}) {
    const i = this.letras.indexOf(letra);
    if (i < 0) return alLlegar();
    const paso = VUELTA / this.letras.length;
    const centro = -i * paso + (Math.random() - .5) * paso * .6;
    if (sinMovimiento() || dura < 400) {
      this.angulo = centro;
      this.llegar(i);
      return alLlegar();
    }
    const libre = (VELOCIDAD.gira * dura) / 1000 / 3.2;
    const falta = ((centro - (this.angulo + libre)) % VUELTA + VUELTA) % VUELTA;
    Object.assign(this, { modo: 'frena', gano: null, desde: this.angulo, viaje: libre + falta, inicio: performance.now(), dura, destino: i, alLlegar });
    this.despertar();
  }

  llegar(i) {
    this.modo = 'cayo';
    this.gano = i;
    this.cayo = performance.now();
    this.despertar();
  }

  parar() { this.modo = 'quieta'; }

  despertar() {
    if (this.vivo) return;
    this.vivo = true;
    this.antes = performance.now();
    const cuadro = (ahora) => {
      if (this.modo === 'quieta') { this.vivo = false; return; }
      this.mover(ahora, Math.max(.001, Math.min(.05, (ahora - this.antes) / 1000)));
      this.antes = ahora;
      if (this.disco) this.pintar(ahora);
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  }

  mover(ahora, dt) {
    const previo = this.angulo;
    if (VELOCIDAD[this.modo] && !(this.modo === 'pasea' && sinMovimiento())) this.angulo += (sinMovimiento() ? .25 : VELOCIDAD[this.modo]) * dt;
    if (this.modo === 'frena') {
      const u = Math.min(1, (ahora - this.inicio) / this.dura);
      this.angulo = this.desde + this.viaje * (1 - (1 - u) ** 3.2);
      if (u === 1) { this.llegar(this.destino); this.alLlegar(); }
    }
    const paso = VUELTA / this.letras.length;
    if (Math.floor(previo / paso + .5) !== Math.floor(this.angulo / paso + .5)) {
      this.golpe = Math.min(1, .45 + (this.angulo - previo) / dt / 7);
      if (this.modo !== 'pasea') this.alTic(this.modo === 'frena');
    }
    this.golpe *= Math.exp(-dt * 13);
  }

  pintar(ahora) {
    const { c, x, y, rd, w, h } = this;
    c.setTransform(this.escala, 0, 0, this.escala, 0, 0);
    c.clearRect(0, 0, w, h);
    c.drawImage(this.marco, 0, 0, w, h);
    c.save();
    c.translate(x, y);
    c.rotate(this.angulo);
    c.drawImage(this.disco, -rd, -rd, rd * 2, rd * 2);
    if (this.gano != null) this.resaltar(ahora);
    c.restore();
    c.drawImage(this.cubo, 0, 0, w, h);
    this.pintarBombillos(ahora);
    this.pintarPuntero();
  }

  resaltar(ahora) {
    const { c, rd } = this;
    const paso = VUELTA / this.letras.length;
    c.rotate(this.gano * paso);
    c.fillStyle = `rgb(255 244 200 / ${.18 + .22 * Math.sin((ahora - this.cayo) / 90) ** 2})`;
    c.strokeStyle = '#fff3c4';
    c.lineWidth = rd * .022;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(0, 0); c.arc(0, 0, rd * .99, -Math.PI / 2 - paso / 2, -Math.PI / 2 + paso / 2); c.closePath();
    c.fill(); c.stroke();
  }

  pintarBombillos(ahora) {
    const { c, x, y, R } = this;
    const compas = { pasea: 420, frena: 150, gira: 95 }[this.modo] ?? 130;
    const corre = Math.floor(ahora / compas);
    for (let i = 0; i < BOMBILLOS; i++) {
      const a = (i / BOMBILLOS) * VUELTA;
      const bx = x + Math.cos(a) * R * .928;
      const by = y + Math.sin(a) * R * .928;
      const prende = this.modo === 'cayo' ? i % 2 === corre % 2 : (i - corre % 4 + BOMBILLOS) % 4 < 2;
      if (prende) {
        c.globalCompositeOperation = 'lighter';
        c.drawImage(this.halo, bx - R * .11, by - R * .11, R * .22, R * .22);
        c.globalCompositeOperation = 'source-over';
      }
      c.fillStyle = prende ? '#fffbe6' : '#b98434';
      c.beginPath(); c.arc(bx, by, R * .023, 0, VUELTA); c.fill();
    }
  }

  pintarPuntero() {
    const { c, x, y, R } = this;
    const largo = R * .245;
    const ancho = R * .078;
    c.save();
    c.translate(x, y - R * 1.01);
    c.rotate(this.golpe * .42);
    c.shadowColor = 'rgb(0 0 0 / .5)';
    c.shadowBlur = R * .04 * this.escala;
    c.shadowOffsetY = R * .02 * this.escala;
    const oro = c.createLinearGradient(-ancho, 0, ancho, 0);
    ['#94641d', '#ffe7a6', '#e3b45c', '#7d5215'].forEach((color, i) => oro.addColorStop(i / 3, color));
    c.fillStyle = oro;
    c.beginPath();
    c.arc(0, 0, ancho, Math.PI, 0); c.quadraticCurveTo(ancho * .9, largo * .5, 0, largo); c.quadraticCurveTo(-ancho * .9, largo * .5, -ancho, 0);
    c.fill();
    c.shadowColor = 'transparent';
    const piedra = c.createRadialGradient(-ancho * .2, -ancho * .25, 0, 0, 0, ancho * .58);
    ['#ffb3ae', '#c8202a', '#6d0a10'].forEach((color, i) => piedra.addColorStop([0, .45, 1][i], color));
    c.fillStyle = piedra;
    c.beginPath(); c.arc(0, 0, ancho * .56, 0, VUELTA); c.fill();
    c.restore();
  }
}
