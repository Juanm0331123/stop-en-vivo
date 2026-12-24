import { randomBytes, randomInt } from 'node:crypto';
import { CLASICAS, bolsa, claveDe, empiezaCon, sacarLetra } from './palabras.js';

export const RONDAS = [3, 5, 7, 10];
export const TIEMPOS = [60, 90, 120, 180, 0];
export const GRACIAS = [0, 10];
export const PUNTOS = { unica: 100, repetida: 50, nada: 0 };
export const TOPE_COLUMNAS = 8;
const TOPE_JUGADORES = 24;
const LARGO_RESPUESTA = 32;

// Lo que dura cada momento, en milisegundos. La letra incluye lo que tarda la ruleta en frenar.
export const FRENADA = 3_200;
export const PAUSAS = { turno: 15_000, letra: FRENADA + 2_300, recoger: 1_500, stop: 3_400 };

export class ErrorDeJuego extends Error {}
const exigir = (condicion, mensaje) => { if (!condicion) throw new ErrorDeJuego(mensaje); };
const limpiar = (texto, largo) => String(texto ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, largo).trim();
const comparable = (nombre) => nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const suma = (lista) => lista.reduce((total, n) => total + (n ?? 0), 0);

export class Mesa {
  constructor({ alCambiar = () => {}, alEscribir = () => {}, pausas = PAUSAS } = {}) {
    this.alCambiar = alCambiar;
    this.alEscribir = alEscribir;
    this.pausas = pausas;
    this.reloj = null;
    this.vaciar();
  }

  vaciar() {
    clearTimeout(this.reloj);
    Object.assign(this, {
      estado: 'sala', ronda: 0, rondas: 5, columnas: [...CLASICAS], tiempo: 120, gracia: 0, dificiles: false,
      letra: null, usadas: [], turnoDe: null, hasta: null, recogeHasta: 0, enGracia: false, corte: null,
      columna: 0, votos: {}, fallos: {}, jugadores: new Map(),
    });
  }

  // -- Personas ----------------------------------------------------------

  entrar(nombreCrudo) {
    const nombre = limpiar(nombreCrudo, 18);
    exigir(nombre.length >= 2, 'Escribe tu nombre, de 2 letras en adelante.');
    const igual = [...this.jugadores.values()].find((j) => comparable(j.nombre) === comparable(nombre));
    if (igual?.liberado) {
      igual.liberado = false;
      igual.clave = randomBytes(18).toString('base64url');
      this.cambio();
      return igual;
    }
    exigir(!igual, `Ya hay alguien que se llama ${nombre}. Agrega tu apellido, o pide al host que pase tu hoja a este aparato.`);
    exigir(this.jugadores.size < TOPE_JUGADORES, 'La sala está llena.');
    const jugador = {
      id: randomBytes(6).toString('hex'), clave: randomBytes(18).toString('base64url'), nombre,
      juega: ['sala', 'turno', 'letra', 'escribir'].includes(this.estado), hoja: this.hojaVacia(), rondas: [], conexiones: 0, liberado: false,
    };
    this.jugadores.set(jugador.id, jugador);
    this.cambio();
    return jugador;
  }

  porClave(clave) {
    return clave ? [...this.jugadores.values()].find((j) => j.clave === clave) : undefined;
  }

  quitar(id) {
    exigir(this.jugadores.delete(id), 'Esa persona ya no está.');
    if (this.estado === 'turno' && this.turnoDe === id) this.turnoDe = null;
    this.cambio();
  }

  liberar(id) {
    const jugador = this.jugadores.get(id);
    exigir(jugador, 'Esa persona ya no está.');
    jugador.liberado = !jugador.liberado;
    this.cambio();
  }

  hojaVacia() { return this.columnas.map(() => ''); }

  jugando() { return [...this.jugadores.values()].filter((j) => j.juega); }

  // -- Preparación -------------------------------------------------------

  configurar({ columnas, rondas, tiempo, gracia, dificiles }) {
    exigir(this.estado === 'sala', 'Eso se cambia antes de empezar.');
    if (columnas !== undefined) {
      exigir(Array.isArray(columnas), 'Esas columnas no se entienden.');
      const limpias = columnas.map((c) => limpiar(c, 22)).filter(Boolean);
      exigir(new Set(limpias.map(comparable)).size === limpias.length, 'Esa columna ya está en la hoja.');
      exigir(limpias.length >= 2, 'La hoja necesita al menos 2 columnas.');
      exigir(limpias.length <= TOPE_COLUMNAS, `La hoja va hasta ${TOPE_COLUMNAS} columnas. Quita una para poner otra.`);
      this.columnas = limpias;
    }
    if (rondas !== undefined) { exigir(RONDAS.includes(rondas), 'Ese número de rondas no existe.'); this.rondas = rondas; }
    if (tiempo !== undefined) { exigir(TIEMPOS.includes(tiempo), 'Ese tiempo no existe.'); this.tiempo = tiempo; }
    if (gracia !== undefined) { exigir(GRACIAS.includes(gracia), 'Esa opción no existe.'); this.gracia = gracia; }
    if (dificiles !== undefined) { exigir(typeof dificiles === 'boolean', 'Esa opción no existe.'); this.dificiles = dificiles; }
    this.cambio();
  }

  // -- Ronda -------------------------------------------------------------

  empezar() {
    exigir(this.estado === 'sala', 'La partida ya empezó.');
    exigir(this.jugadores.size >= 2, 'Hacen falta al menos 2 personas.');
    this.ronda = 1;
    for (const j of this.jugadores.values()) j.rondas = [];
    this.pedirLetra();
  }

  // Cada ronda le toca a otra persona frenar la ruleta; si no lo hace, para sola.
  pedirLetra(avanza = 0) {
    const gente = [...this.jugadores.values()];
    exigir(gente.length > 0, 'No queda nadie en la mesa.');
    this.ronda += avanza;
    const presentes = gente.filter((j) => j.conexiones > 0);
    const desde = gente.findIndex((j) => j.id === this.turnoDe);
    const orden = [...gente.slice(desde + 1), ...gente.slice(0, desde + 1)].filter((j) => !presentes.length || presentes.includes(j));
    this.turnoDe = (desde < 0 ? orden[randomInt(orden.length)] : orden[0]).id;
    for (const j of gente) { j.juega = true; j.hoja = this.hojaVacia(); }
    Object.assign(this, { estado: 'turno', letra: null, corte: null, enGracia: false, columna: 0, votos: {}, fallos: {} });
    this.programar(this.pausas.turno, () => this.pararLetra());
    this.cambio();
  }

  pararLetra(jugador) {
    exigir(this.estado === 'turno', 'La letra ya salió.');
    exigir(!jugador || jugador.id === this.turnoDe, 'Esta vez la para otra persona.');
    this.letra = sacarLetra(this.usadas, this.dificiles);
    this.usadas.push(this.letra);
    this.estado = 'letra';
    this.programar(this.pausas.letra, () => this.abrirHojas());
    this.cambio();
  }

  abrirHojas() {
    this.estado = 'escribir';
    this.programar(this.tiempo * 1000, () => this.parar('tiempo'));
    this.cambio();
  }

  cambiarLetra() {
    exigir(['letra', 'escribir'].includes(this.estado), 'La letra se cambia mientras se escribe.');
    this.pedirLetra();
  }

  anotar(jugador, hoja) {
    exigir(Array.isArray(hoja) && hoja.length === this.columnas.length, 'Esa hoja no es de esta ronda.');
    jugador.hoja = hoja.map((r) => limpiar(r, LARGO_RESPUESTA));
  }

  escribir(jugador, ronda, hoja) {
    const recogiendo = this.estado === 'stop' && Date.now() <= this.recogeHasta;
    exigir((this.estado === 'escribir' || recogiendo) && jugador.juega && ronda === this.ronda, 'Ya no se puede escribir.');
    const antes = this.llenas(jugador);
    this.anotar(jugador, hoja);
    this.guardar?.();
    if (this.llenas(jugador) !== antes) this.alEscribir();
  }

  llenas(jugador) { return jugador.hoja.filter((r) => empiezaCon(r, this.letra ?? '')).length; }

  cantarStop(jugador, ronda, hoja) {
    exigir(this.estado === 'escribir' && jugador.juega && ronda === this.ronda, 'Ya cantaron stop.');
    this.anotar(jugador, hoja);
    exigir(this.llenas(jugador) === this.columnas.length, `Para cantar stop, llena todas las columnas con palabras que empiecen por ${this.letra}.`);
    exigir(!this.enGracia, 'Ya cantaron stop.');
    this.corte = { motivo: 'jugador', id: jugador.id, nombre: jugador.nombre };
    if (!this.gracia) return this.parar('jugador');
    this.enGracia = true;
    const queda = this.hasta ? this.hasta - Date.now() : Infinity;
    if (queda > this.gracia * 1000) this.programar(this.gracia * 1000, () => this.parar('jugador'));
    this.cambio();
  }

  // Al parar, los aparatos mandan lo último que alcanzaron a escribir y luego se revisa.
  parar(motivo) {
    exigir(this.estado === 'escribir', 'No hay una ronda en juego.');
    if (motivo !== 'jugador' && !this.corte) this.corte = { motivo };
    this.estado = 'stop';
    this.enGracia = false;
    this.recogeHasta = Date.now() + this.pausas.recoger;
    this.programar(this.pausas.stop, () => this.revisar());
    this.cambio();
  }

  programar(espera, hacer) {
    clearTimeout(this.reloj);
    this.hasta = espera ? Date.now() + espera : null;
    if (espera) this.reloj = setTimeout(hacer, espera);
  }

  // -- Revisión ----------------------------------------------------------

  revisar(columna = 0) {
    this.programar(0);
    this.estado = 'revision';
    this.columna = columna;
    this.cambio();
  }

  // Revisa quien frenó la ruleta en esta ronda. El host siempre puede: llega sin jugador.
  revisor() { return this.jugadores.get(this.turnoDe); }

  exigirRevisor(jugador) {
    const revisor = this.revisor();
    exigir(!jugador || jugador === revisor, revisor ? `Esta ronda la revisa ${revisor.nombre}.` : 'Esta ronda la revisa el host.');
  }

  mirar(columna, jugador) {
    exigir(this.estado === 'revision', 'No hay respuestas en revisión.');
    this.exigirRevisor(jugador);
    exigir(Number.isInteger(columna) && columna >= 0 && columna < this.columnas.length, 'Esa columna no existe.');
    this.columna = columna;
    this.cambio();
  }

  votar(jugador, columna, autorId, anula) {
    exigir(this.estado === 'revision' && columna === this.columna, 'Esa columna ya se revisó.');
    this.exigirRevisor(jugador);
    const autor = this.jugadores.get(autorId);
    exigir(autor?.juega && autor.hoja[columna], 'Esa respuesta no existe.');
    exigir(autor !== jugador, 'Tu propia respuesta la revisa el host.');
    (this.votos[columna] ??= {})[autorId] = anula ? [jugador.id] : [];
    this.cambio();
  }

  // El host tiene la última palabra: 0, 50, 100, o null para dejar la cuenta automática.
  fallar(autorId, puntos) {
    exigir(this.estado === 'revision', 'No hay respuestas en revisión.');
    exigir(this.jugadores.get(autorId)?.juega, 'Esa persona no juega esta ronda.');
    exigir(puntos === null || Object.values(PUNTOS).includes(puntos), 'Ese puntaje no existe.');
    const fallos = (this.fallos[this.columna] ??= {});
    if (puntos === null) delete fallos[autorId];
    else fallos[autorId] = puntos;
    this.cambio();
  }

  calificar(columna) {
    const gente = this.jugando();
    const filas = gente.map((j) => {
      const texto = j.hoja[columna] ?? '';
      const fallo = this.fallos[columna]?.[j.id];
      const anulada = Boolean(this.votos[columna]?.[j.id]?.includes(this.turnoDe));
      let motivo = null;
      if (!texto) motivo = 'vacia';
      else if (!empiezaCon(texto, this.letra)) motivo = 'letra';
      else if (anulada) motivo = 'anulada';
      return { id: j.id, nombre: j.nombre, texto, clave: claveDe(texto), anulada, fallo, motivo, vale: fallo === undefined ? !motivo : fallo > 0 };
    });
    const veces = new Map();
    for (const f of filas) if (f.vale && f.clave) veces.set(f.clave, (veces.get(f.clave) ?? 0) + 1);
    return filas.map(({ clave, vale, ...f }) => {
      const iguales = vale ? veces.get(clave) ?? 1 : 0;
      const puntos = f.fallo ?? (!vale ? PUNTOS.nada : iguales > 1 ? PUNTOS.repetida : PUNTOS.unica);
      return { ...f, puntos, motivo: f.fallo !== undefined ? 'host' : f.motivo ?? (iguales > 1 ? 'repetida' : 'unica'), grupo: iguales > 1 ? clave : null };
    });
  }

  tabla(hasta = this.columnas.length - 1) {
    return this.columnas.slice(0, hasta + 1).map((_, c) => this.calificar(c));
  }

  cerrarRonda(jugador) {
    exigir(this.estado === 'revision', 'Primero hay que revisar las respuestas.');
    this.exigirRevisor(jugador);
    const tabla = this.tabla();
    for (const j of this.jugadores.values()) {
      j.rondas[this.ronda - 1] = j.juega ? suma(tabla.map((filas) => filas.find((f) => f.id === j.id).puntos)) : 0;
    }
    this.estado = 'puntos';
    this.cambio();
  }

  volver() {
    exigir(this.estado === 'puntos', 'Ya no se puede volver a la revisión.');
    for (const j of this.jugadores.values()) j.rondas.length = Math.min(j.rondas.length, this.ronda - 1);
    this.revisar(this.columnas.length - 1);
  }

  seguir() {
    exigir(this.estado === 'puntos', 'Primero cierra la revisión.');
    if (this.ronda >= this.rondas) return this.terminar();
    this.pedirLetra(1);
  }

  terminar() {
    exigir(this.estado === 'puntos', 'Primero cierra la revisión.');
    this.estado = 'final';
    this.cambio();
  }

  otraRonda() {
    exigir(this.estado === 'final', 'La partida no ha terminado.');
    this.pedirLetra(1);
    this.rondas = this.ronda;
    this.cambio();
  }

  nuevaPartida() {
    this.programar(0);
    const rondas = RONDAS.includes(this.rondas) ? this.rondas : 5;
    Object.assign(this, { estado: 'sala', ronda: 0, rondas, letra: null, usadas: [], turnoDe: null, corte: null, enGracia: false, columna: 0, votos: {}, fallos: {} });
    for (const j of this.jugadores.values()) Object.assign(j, { juega: true, rondas: [], hoja: this.hojaVacia() });
    this.cambio();
  }

  reiniciarTodo() {
    this.vaciar();
    this.cambio();
  }

  // -- Lo que ve cada quien ----------------------------------------------

  cambio() {
    this.guardar?.();
    this.alCambiar();
  }

  posiciones() {
    const lista = [...this.jugadores.values()].map((j) => ({ id: j.id, nombre: j.nombre, puntos: suma(j.rondas), ultima: j.rondas[this.ronda - 1] ?? 0, rondas: j.rondas }));
    lista.sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre, 'es'));
    return lista.map((j) => ({ ...j, puesto: 1 + lista.filter((x) => x.puntos > j.puntos).length }));
  }

  comun() {
    return {
      estado: this.estado, ronda: this.ronda, rondas: this.rondas, columnas: this.columnas, columna: this.columna, letra: this.letra,
      tiempo: this.tiempo, gracia: this.gracia, enGracia: this.enGracia, corte: this.corte, usadas: this.usadas, bolsa: bolsa(this.dificiles),
      turno: this.estado === 'turno' ? this.jugadores.get(this.turnoDe)?.nombre ?? null : null,
      revisa: this.estado === 'revision' ? this.revisor()?.nombre ?? null : null,
      quedan: this.hasta ? Math.max(0, this.hasta - Date.now()) : null,
      frenada: this.estado === 'letra' ? Math.max(0, this.hasta - Date.now() - Math.max(0, this.pausas.letra - FRENADA)) : 0,
    };
  }

  vistaHost() {
    const revisando = this.estado === 'revision' || this.estado === 'puntos';
    return {
      ...this.comun(), dificiles: this.dificiles, posiciones: this.posiciones(),
      tabla: revisando ? this.tabla(this.estado === 'puntos' ? undefined : this.columna) : [],
      jugadores: [...this.jugadores.values()].map((j) => ({
        id: j.id, nombre: j.nombre, conectado: j.conexiones > 0, liberado: j.liberado, juega: j.juega, llenas: this.letra ? this.llenas(j) : 0,
      })),
    };
  }

  vistaJugador(jugador) {
    const { estado } = this;
    const posiciones = ['puntos', 'final'].includes(estado) ? this.posiciones().map(({ id, rondas, ...p }) => ({ ...p, yo: id === jugador.id })) : [];
    return {
      ...this.comun(), personas: this.jugadores.size, posiciones,
      respuestas: estado !== 'revision' ? [] : this.calificar(this.columna).filter((f) => f.texto).map(({ fallo, ...f }) => ({
        ...f, yo: f.id === jugador.id,
      })),
      yo: {
        nombre: jugador.nombre, papel: [...this.jugadores.keys()].indexOf(jugador.id) % 5, juega: jugador.juega, hoja: jugador.hoja, turno: estado === 'turno' && this.turnoDe === jugador.id, revisa: estado === 'revision' && this.revisor() === jugador,
        puntos: suma(jugador.rondas),
        columna: estado === 'revision' && jugador.juega ? this.calificar(this.columna).find((f) => f.id === jugador.id) : null,
      },
    };
  }

  // -- Respaldo ----------------------------------------------------------

  aJSON() {
    const { estado, ronda, rondas, columnas, tiempo, gracia, dificiles, letra, usadas, turnoDe, hasta, enGracia, corte, columna, votos, fallos } = this;
    const jugadores = [...this.jugadores.values()].map(({ conexiones, ...resto }) => resto);
    return { estado, ronda, rondas, columnas, tiempo, gracia, dificiles, letra, usadas, turnoDe, hasta, enGracia, corte, columna, votos, fallos, jugadores };
  }

  // Si el servidor se cae a mitad de una ronda, el reloj sigue donde iba y nadie pierde lo escrito.
  restaurar({ jugadores, ...datos }) {
    this.vaciar();
    Object.assign(this, datos);
    this.jugadores = new Map(jugadores.map((j) => [j.id, { ...j, conexiones: 0 }]));
    const sigue = {
      turno: () => this.pararLetra(), letra: () => this.abrirHojas(), stop: () => this.revisar(),
      escribir: () => this.parar(this.enGracia ? 'jugador' : 'tiempo'),
    }[this.estado];
    this.programar(sigue && this.hasta ? Math.max(4_000, this.hasta - Date.now()) : 0, sigue);
  }
}
