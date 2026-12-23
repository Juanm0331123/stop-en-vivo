// Todo lo que suena se fabrica aquí con osciladores y ruido; solo la voz viene de archivos.
const azar = (a, b) => a + Math.random() * (b - a);

export class Sonido {
  constructor({ efectos = true, voz = true, musica = true } = {}) {
    this.activos = { efectos, voz, musica };
    this.voces = new Map();
    this.quiereMusica = false;
    this.hablando = [];
  }

  activar() {
    this.preparar();
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    if (this.quiereMusica) this.musica(true);
  }

  preparar(ctx) {
    if (this.ctx) return;
    this.ctx = ctx ?? new (window.AudioContext ?? window.webkitAudioContext)({ latencyHint: 'interactive' });
    const c = this.ctx;
    const limite = c.createDynamicsCompressor();
    limite.threshold.value = -10;
    limite.ratio.value = 12;
    limite.attack.value = .003;
    limite.release.value = .2;
    const salida = c.createGain();
    salida.gain.value = .86;
    limite.connect(salida).connect(c.destination);

    const bus = (volumen, destino = limite) => { const g = c.createGain(); g.gain.value = volumen; g.connect(destino); return g; };
    this.paso = bus(1);
    this.efectos = bus(this.activos.efectos ? .8 : 0, this.paso);
    this.canto = bus(this.activos.voz ? 1 : 0);
    this.fondo = bus(0);

    const sala = c.createConvolver();
    sala.buffer = this.fabricar(1.8, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 3.6), 2);
    this.eco = c.createGain();
    this.eco.gain.value = .22;
    this.eco.connect(sala);
    sala.connect(this.efectos);
    this.ecoFondo = c.createGain();
    this.ecoFondo.gain.value = .35;
    const salaFondo = c.createConvolver();
    salaFondo.buffer = sala.buffer;
    this.ecoFondo.connect(salaFondo);
    salaFondo.connect(this.fondo);

    const golpe = (modos, ruido) => (t) => modos.reduce((s, [f, a, d]) => s + a * Math.sin(6.2832 * f * t) * Math.exp(-t * d), 0)
      + (Math.random() * 2 - 1) * ruido * Math.exp(-t * 900);
    this.madera = this.fabricar(.16, golpe([[310, .7, 38], [742, .35, 60], [1490, .15, 110]], .25));
    this.chasquido = this.fabricar(.07, golpe([[1250, .5, 110], [2900, .35, 170], [5200, .15, 260]], .5));
    this.soplo = this.fabricar(1, () => Math.random() * 2 - 1);
  }

  fabricar(segundos, onda, canales = 1) {
    const { sampleRate } = this.ctx;
    const buffer = this.ctx.createBuffer(canales, Math.ceil(segundos * sampleRate), sampleRate);
    for (let c = 0; c < canales; c++) {
      const datos = buffer.getChannelData(c);
      for (let i = 0; i < datos.length; i++) datos[i] = onda(i / sampleRate);
    }
    return buffer;
  }

  ajustar(cual, encendido) {
    this.activos[cual] = encendido;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (cual === 'efectos') this.efectos.gain.setTargetAtTime(encendido ? .8 : 0, t, .03);
    if (cual === 'voz') this.canto.gain.setTargetAtTime(encendido ? 1 : 0, t, .03);
    if (cual === 'musica') this.musica(this.quiereMusica);
  }

  get listo() { return this.ctx?.state === 'running'; }

  toca(buffer, { t = this.ctx.currentTime, volumen = 1, paso = 1, lado = 0, eco = false, destino = this.efectos } = {}) {
    const fuente = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    const p = this.ctx.createStereoPanner();
    fuente.buffer = buffer;
    fuente.playbackRate.value = paso;
    g.gain.value = volumen;
    p.pan.value = lado;
    fuente.connect(g).connect(p).connect(destino);
    if (eco) p.connect(this.eco);
    fuente.start(t);
    return fuente;
  }

  tono({ f, t, dura, volumen, tipo = 'sine', ataque = .004, destino = this.efectos, eco = this.eco, filtro }) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = tipo;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volumen, t + ataque);
    g.gain.exponentialRampToValueAtTime(.0001, t + dura);
    let salida = o;
    if (filtro) {
      const b = this.ctx.createBiquadFilter();
      b.type = 'lowpass';
      b.frequency.setValueAtTime(filtro * .4, t);
      b.frequency.linearRampToValueAtTime(filtro, t + ataque * 1.6);
      b.frequency.exponentialRampToValueAtTime(filtro * .35, t + dura);
      salida = o.connect(b);
    }
    salida.connect(g).connect(destino);
    if (eco) g.connect(eco);
    o.start(t);
    o.stop(t + dura + .05);
    return o;
  }

  vibrafono(f, t, volumen = .3, dura = 1.8, destino = this.efectos, eco = this.eco) {
    this.tono({ f, t, dura, volumen, destino, eco });
    this.tono({ f: f * 4, t, dura: dura * .35, volumen: volumen * .22, destino, eco });
    this.tono({ f: f * 9.2, t, dura: .09, volumen: volumen * .12, destino, eco });
  }

  metal(f, t, dura, volumen) {
    for (const desafina of [-4, 0, 5]) {
      this.tono({ f, t, dura, volumen: volumen / 3, tipo: 'sawtooth', ataque: .035, filtro: Math.min(5200, f * 6) }).detune.value = desafina;
    }
  }

  destello(t, volumen, dura) {
    const filtro = this.ctx.createBiquadFilter();
    filtro.type = 'highpass';
    filtro.frequency.value = 5200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volumen, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + dura);
    const aire = this.ctx.createBufferSource();
    aire.buffer = this.soplo;
    aire.loop = true;
    aire.connect(filtro).connect(g).connect(this.efectos);
    aire.start(t);
    aire.stop(t + dura);
  }

  // La ruleta: un golpe de lengüeta por casilla.
  tic(agudo = false) {
    if (!this.listo) return;
    this.toca(this.chasquido, { volumen: agudo ? .5 : .28, paso: agudo ? 1.5 : azar(1, 1.12) });
  }

  // La ruleta se detiene en la letra.
  golpe() {
    if (!this.listo) return;
    const t = this.ctx.currentTime;
    this.tono({ f: 96, t, dura: .6, volumen: .95 }).frequency.exponentialRampToValueAtTime(42, t + .32);
    this.toca(this.madera, { volumen: .9, paso: .5, eco: true });
    this.destello(t, .12, .7);
    [392, 523.25, 783.99].forEach((f, i) => this.vibrafono(f, t + .06 + i * .05, .2, 1.3));
  }

  // Frenazo: el chillido de las llantas y el golpe de la señal.
  frenazo() {
    if (!this.listo) return;
    const t = this.ctx.currentTime;
    const chillido = this.ctx.createGain();
    chillido.gain.setValueAtTime(.0001, t);
    chillido.gain.linearRampToValueAtTime(.2, t + .04);
    chillido.gain.setValueAtTime(.2, t + .34);
    chillido.gain.exponentialRampToValueAtTime(.0001, t + .62);
    const boca = this.ctx.createBiquadFilter();
    boca.type = 'bandpass';
    boca.Q.value = 5;
    boca.frequency.setValueAtTime(2300, t);
    boca.frequency.linearRampToValueAtTime(1350, t + .6);
    boca.connect(chillido).connect(this.efectos);
    chillido.connect(this.eco);
    for (const [f, d] of [[1180, 0], [1243, 9], [1761, -7]]) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = d;
      o.frequency.setValueAtTime(f, t);
      for (let k = 1; k <= 12; k++) o.frequency.linearRampToValueAtTime(f * (1 - k * .026) * azar(.985, 1.015), t + k * .05);
      o.connect(boca);
      o.start(t);
      o.stop(t + .65);
    }
    const goma = this.ctx.createBufferSource();
    goma.buffer = this.soplo;
    goma.connect(boca);
    goma.start(t, 0, .62);
    this.tono({ f: 110, t: t + .1, dura: .8, volumen: 1 }).frequency.exponentialRampToValueAtTime(38, t + .5);
    this.toca(this.madera, { t: t + .1, volumen: 1, paso: .42, eco: true });
    this.metal(146.83, t + .1, .5, .3);
    this.metal(220, t + .1, .5, .2);
  }

  segundo(queda) {
    if (!this.listo) return;
    this.vibrafono(queda <= 3 ? 1046.5 : 783.99, this.ctx.currentTime, queda <= 3 ? .34 : .22, .3);
  }

  // Raya de esfero cada vez que se destapa una columna.
  lapiz() {
    if (!this.listo) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      const filtro = this.ctx.createBiquadFilter();
      filtro.type = 'bandpass';
      filtro.Q.value = 1.4;
      filtro.frequency.setValueAtTime(azar(2600, 3400), t + i * .085);
      filtro.frequency.linearRampToValueAtTime(azar(4200, 5600), t + i * .085 + .07);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(.0001, t + i * .085);
      g.gain.linearRampToValueAtTime(.2, t + i * .085 + .025);
      g.gain.linearRampToValueAtTime(.0001, t + i * .085 + .08);
      const aire = this.ctx.createBufferSource();
      aire.buffer = this.soplo;
      aire.connect(filtro).connect(g).connect(this.efectos);
      aire.start(t + i * .085, Math.random() * .8, .09);
    }
  }

  tachar() {
    if (!this.listo) return;
    const t = this.ctx.currentTime;
    this.tono({ f: 233.08, t, dura: .22, volumen: .22, tipo: 'square', ataque: .01, filtro: 900 });
    this.tono({ f: 174.61, t: t + .14, dura: .4, volumen: .24, tipo: 'square', ataque: .01, filtro: 800 });
  }

  tabla(filas) {
    if (!this.listo) return;
    const t = this.ctx.currentTime;
    const escala = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
    for (let i = 0; i < filas; i++) this.vibrafono(escala[Math.max(0, Math.min(7, 8 - filas + i))], t + i * .12, .2, .8);
  }

  entra() {
    if (!this.listo) return;
    const t = this.ctx.currentTime;
    this.toca(this.madera, { volumen: .4, paso: 1.5, eco: true });
    this.vibrafono(587.33, t + .05, .16, .8);
  }

  cohete() {
    if (!this.listo) return;
    const t = this.ctx.currentTime;
    this.tono({ f: azar(70, 95), t, dura: .45, volumen: .55 }).frequency.exponentialRampToValueAtTime(38, t + .4);
    this.destello(t, .13, .5);
    for (let i = 0; i < 9; i++) this.toca(this.chasquido, { t: t + azar(.1, .7), volumen: azar(.1, .28), paso: azar(1.2, 2), lado: azar(-.8, .8), eco: true });
  }

  telon() {
    if (!this.listo) return;
    const t = this.ctx.currentTime;
    for (const [d, sube] of [[0, 1], [1.75, 0]]) {
      const filtro = this.ctx.createBiquadFilter();
      filtro.type = 'bandpass';
      filtro.Q.value = .8;
      filtro.frequency.setValueAtTime(sube ? 300 : 900, t + d);
      filtro.frequency.linearRampToValueAtTime(sube ? 1100 : 300, t + d + .5);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(.0001, t + d);
      g.gain.linearRampToValueAtTime(.2, t + d + .22);
      g.gain.linearRampToValueAtTime(.0001, t + d + .55);
      const aire = this.ctx.createBufferSource();
      aire.buffer = this.soplo;
      aire.connect(filtro).connect(g).connect(this.efectos);
      aire.start(t + d, 0, .6);
    }
    [261.63, 329.63, 392, 523.25].forEach((f) => { this.metal(f, t + .5, .9, .16); this.metal(f / 2, t + .5, .9, .1); });
    this.toca(this.madera, { t: t + .5, volumen: .6, paso: .45, eco: true });
  }

  fanfarria() {
    if (!this.listo) return 0;
    const t = this.ctx.currentTime + .03;
    const p = .15;
    [[392, 0, 1], [392, 1, 1], [493.88, 2, 1], [587.33, 3, 2], [493.88, 5, 1], [587.33, 6, 2.4]].forEach(([f, n, d]) => {
      this.metal(f, t + n * p, d * p * 1.5, .34);
      this.metal(f / 2, t + n * p, d * p * 1.5, .2);
    });
    [[261.63, 329.63, 392, 523.25], [293.66, 369.99, 440, 587.33], [293.66, 392, 493.88, 783.99]].forEach((acorde, i) => {
      const inicio = t + [9, 11, 13][i] * p;
      acorde.forEach((f) => this.metal(f, inicio, i === 2 ? 2 : .4, .2));
      this.tono({ f: [65.41, 73.42, 98][i], t: inicio, dura: i === 2 ? 1.6 : .5, volumen: .5 });
      this.toca(this.madera, { t: inicio, volumen: .5, paso: .45, eco: true });
    });
    [783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32].forEach((f, i) => this.vibrafono(f, t + 13 * p + i * .075, .15, 1.6));
    const platillo = this.ctx.createBiquadFilter();
    platillo.type = 'highpass';
    platillo.frequency.value = 6000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(.0001, t + 8 * p);
    g.gain.exponentialRampToValueAtTime(.13, t + 13 * p);
    g.gain.exponentialRampToValueAtTime(.0001, t + 13 * p + 1.8);
    const aire = this.ctx.createBufferSource();
    aire.buffer = this.soplo;
    aire.loop = true;
    aire.connect(platillo).connect(g).connect(this.efectos);
    aire.start(t + 8 * p);
    aire.stop(t + 13 * p + 1.9);
    return 3;
  }

  async cargarVoz(clave) {
    if (!this.voces.has(clave)) {
      this.voces.set(clave, fetch(`/voz/${clave}.mp3`).then((r) => r.arrayBuffer()).then((b) => this.ctx.decodeAudioData(b))
        .catch(() => { this.voces.delete(clave); return null; }));
    }
    return this.voces.get(clave);
  }

  // Con despues, espera a que termine lo que se está diciendo; sin él, lo interrumpe.
  decir(clave, espera = 0, despues = false) {
    if (!this.listo) return;
    const pedido = this.ctx.currentTime;
    if (!despues) this.turno = (this.turno ?? 0) + 1;
    const { turno, fila } = this;
    this.fila = (async () => {
      const buffer = await this.cargarVoz(clave);
      if (despues) await fila;
      if (!buffer || turno !== this.turno) return;
      const desde = despues ? Math.max(this.hastaVoz ?? 0, pedido) : pedido;
      const t = Math.max(desde + espera, this.ctx.currentTime);
      if (!despues) {
        for (const voz of this.hablando) voz.stop(t);
        this.hablando = [];
      }
      this.hablando.push(this.toca(buffer, { t, volumen: 1.2, destino: this.canto }));
      this.hastaVoz = t + buffer.duration;
      if (this.activos.voz) {
        this.paso.gain.setTargetAtTime(.5, t, .06);
        this.paso.gain.setTargetAtTime(1, this.hastaVoz, .3);
      }
      if (this.sonando) {
        this.fondo.gain.setTargetAtTime(.12, t, .1);
        this.fondo.gain.setTargetAtTime(.42, this.hastaVoz, .5);
      }
    })();
  }

  musica(quiere) {
    this.quiereMusica = quiere;
    if (!this.listo) return;
    const suena = quiere && this.activos.musica;
    if (suena === Boolean(this.sonando)) return;
    const t = this.ctx.currentTime;
    this.fondo.gain.cancelScheduledValues(t);
    this.fondo.gain.setTargetAtTime(suena ? .42 : 0, t, suena ? .8 : .35);
    clearInterval(this.sonando);
    this.sonando = null;
    if (!suena) return;
    this.compas = 0;
    this.siguiente = t + .15;
    this.melodia = 4;
    this.sonando = setInterval(() => this.componer(), 250);
    this.componer();
  }
  // En la sala suena suave; al escribir entra el tictac y aprieta en el último medio minuto.
  ambiente(modo) { this.modo = modo; this.musica(modo !== 'silencio'); }

  componer() {
    const ACORDES = [[130.81, 329.63, 392, 493.88], [110, 329.63, 392, 440], [87.31, 349.23, 440, 523.25], [98, 293.66, 392, 493.88]];
    const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    while (this.siguiente < this.ctx.currentTime + .6) {
      const t = this.siguiente;
      const escribe = this.modo === 'escribir' || this.modo === 'apura';
      const tiempo = { escribir: .27, apura: .21 }[this.modo] ?? .36;
      const pulso = this.compas % 8;
      const [bajo, ...notas] = ACORDES[Math.floor(this.compas / 8) % 4];
      const en = { destino: this.fondo, eco: this.ecoFondo };
      if (pulso === 0 || pulso === 5 || (pulso === 3 && escribe)) this.tono({ f: bajo * (pulso === 3 ? 1.5 : 1), t, dura: tiempo * 1.7, volumen: .38, tipo: 'triangle', ataque: .008, ...en });
      if (escribe) this.toca(this.madera, { t, volumen: pulso % 2 ? .16 : .3, paso: pulso % 2 ? 2.1 : 1.6, destino: this.fondo });
      if ([2, 4, 6].includes(pulso)) this.vibrafono(notas[(pulso / 2 - 1) % 3], t, .1, .5, this.fondo, this.ecoFondo);
      if (Math.random() < (pulso % 2 ? .22 : .5)) {
        this.melodia = Math.max(0, Math.min(6, this.melodia + [-2, -1, 1, 2][Math.floor(Math.random() * 4)]));
        this.vibrafono(PENTA[this.melodia], t + azar(0, .01), azar(.12, .18), .9, this.fondo, this.ecoFondo);
      }
      this.compas += 1;
      this.siguiente += tiempo;
    }
  }
}
