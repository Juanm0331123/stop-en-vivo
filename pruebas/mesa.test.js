import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as esperar } from 'node:timers/promises';
import { ErrorDeJuego, Mesa } from '../mesa.js';
import { CATEGORIAS, CLASICAS, FACILES, bolsa, claveDe, empiezaCon, plano, sacarLetra } from '../palabras.js';

const LENTAS = { turno: 60_000, letra: 60_000, recoger: 60_000, stop: 60_000 };
const falla = (accion, patron) => assert.throws(accion, (e) => e instanceof ErrorDeJuego && patron.test(e.message));
const mesaCon = (...nombres) => {
  const mesa = new Mesa({ pausas: LENTAS });
  const gente = nombres.map((n) => { const j = mesa.entrar(n); j.conexiones = 1; return j; });
  return [mesa, ...gente];
};
// Deja la ronda lista para escribir con la letra y las columnas dadas.
const escribiendo = (letra, columnas, ...nombres) => {
  const [mesa, ...gente] = mesaCon(...nombres);
  mesa.configurar({ columnas, tiempo: 0 });
  mesa.empezar();
  mesa.pararLetra();
  mesa.letra = letra;
  mesa.abrirHojas();
  return [mesa, ...gente];
};
const revisando = (letra, columnas, hojas) => {
  const [mesa, ...gente] = escribiendo(letra, columnas, ...Object.keys(hojas));
  gente.forEach((j) => mesa.escribir(j, 1, hojas[j.nombre]));
  mesa.parar('host');
  mesa.revisar();
  return [mesa, ...gente];
};
const puntos = (mesa, columna = mesa.columna) => mesa.calificar(columna).map((f) => f.puntos);
const motivos = (mesa) => mesa.calificar(mesa.columna).map((f) => f.motivo);
const cerrar = (mesa) => { clearTimeout(mesa.reloj); };

test('las tildes, las mayúsculas y los signos no cambian la palabra, pero la eñe sí', () => {
  assert.equal(plano('  ¡ÁRBOL  de Níspero! '), 'arbol de nispero');
  assert.equal(plano('Ñame'), 'ñame');
  assert.notEqual(claveDe('ano'), claveDe('año'));
  assert.equal(claveDe('La Guayaba'), claveDe('guayaba'));
  assert.equal(claveDe('Nueva York'), claveDe('nueva-york'));
});

test('una respuesta vale con la inicial de la palabra o la que sigue al artículo', () => {
  for (const [texto, letra] of [['Ángela', 'A'], ['La Paz', 'P'], ['La Paz', 'L'], ['el Salvador', 'E'], ['El Salvador', 'S'], ['ñame', 'Ñ'], ['un lápiz', 'L']]) {
    assert.equal(empiezaCon(texto, letra), true, `${texto} con ${letra}`);
  }
  for (const [texto, letra] of [['Ñame', 'N'], ['Nariz', 'Ñ'], ['Pera', 'B'], ['', 'A'], ['¡!', 'A'], ['Lana', 'A']]) {
    assert.equal(empiezaCon(texto, letra), false, `${texto} con ${letra}`);
  }
});

test('las letras salen parejas y no se repiten hasta acabar la bolsa', () => {
  const veces = {};
  for (let k = 0; k < 40_000; k++) { const l = sacarLetra([], false); veces[l] = (veces[l] ?? 0) + 1; }
  assert.deepEqual(Object.keys(veces).sort(), [...FACILES].sort());
  for (const l of FACILES) assert.ok(Math.abs(veces[l] - 2000) < 260, `${l}: ${veces[l]}`);
  const usadas = [];
  for (let k = 0; k < bolsa(true).length; k++) usadas.push(sacarLetra(usadas, true));
  assert.equal(new Set(usadas).size, 27);
  assert.notEqual(sacarLetra(usadas, true), usadas.at(-1));
});

test('no entran dos personas con el mismo nombre, salvo que el host pase la hoja', () => {
  const [mesa, ana] = mesaCon('Ana María', 'Beto');
  falla(() => mesa.entrar('ana maria'), /Ya hay alguien/);
  falla(() => mesa.entrar(' x '), /2 letras/);
  const { clave } = ana;
  mesa.liberar(ana.id);
  assert.equal(mesa.entrar('ANA MARÍA').id, ana.id);
  assert.notEqual(ana.clave, clave);
  assert.equal(mesa.porClave(clave), undefined);
});

test('la hoja se arma en la sala, con 2 a 8 columnas distintas', () => {
  const [mesa] = mesaCon('Ana', 'Beto');
  assert.deepEqual(mesa.columnas, CLASICAS);
  mesa.configurar({ columnas: ['Animal', ' Jefe  famoso '], rondas: 3, tiempo: 60, gracia: 10, dificiles: true });
  assert.deepEqual(mesa.columnas, ['Animal', 'Jefe famoso']);
  falla(() => mesa.configurar({ columnas: ['Animal'] }), /al menos 2/);
  falla(() => mesa.configurar({ columnas: ['Animal', 'animál'] }), /ya está/);
  falla(() => mesa.configurar({ columnas: CATEGORIAS.slice(0, 9) }), /hasta 8/);
  falla(() => mesa.configurar({ columnas: 'Animal' }), /no se entienden/);
  for (const malo of [{ rondas: 4 }, { tiempo: 5 }, { gracia: 3 }, { dificiles: 'si' }]) falla(() => mesa.configurar(malo), /no existe/);
  mesa.empezar();
  falla(() => mesa.configurar({ rondas: 5 }), /antes de empezar/);
  cerrar(mesa);
});

test('la letra la para una persona distinta en cada ronda', () => {
  const [mesa, ...gente] = mesaCon('Ana', 'Beto', 'Caro');
  mesa.empezar();
  const turnos = [];
  for (let k = 0; k < 6; k++) {
    turnos.push(mesa.turnoDe);
    const otro = gente.find((j) => j.id !== mesa.turnoDe);
    falla(() => mesa.pararLetra(otro), /otra persona/);
    mesa.pararLetra(gente.find((j) => j.id === mesa.turnoDe));
    falla(() => mesa.pararLetra(), /ya salió/);
    mesa.cambiarLetra();
  }
  assert.equal(new Set(turnos.slice(0, 3)).size, 3);
  assert.deepEqual(turnos.slice(0, 3), turnos.slice(3));
  assert.equal(new Set(mesa.usadas).size, 6);
  cerrar(mesa);
});

test('el turno se salta a quien no está conectado', () => {
  const [mesa, ana, beto, caro] = mesaCon('Ana', 'Beto', 'Caro');
  ana.conexiones = 0;
  caro.conexiones = 0;
  mesa.empezar();
  for (let k = 0; k < 4; k++) { assert.equal(mesa.turnoDe, beto.id); mesa.pararLetra(); mesa.cambiarLetra(); }
  cerrar(mesa);
});

test('con una sola persona no empieza', () => {
  const [mesa] = mesaCon('Ana');
  falla(() => mesa.empezar(), /al menos 2/);
});

test('solo canta stop quien llenó todo con la letra', () => {
  const [mesa, ana, beto] = escribiendo('M', ['Nombre', 'Animal'], 'Ana', 'Beto');
  falla(() => mesa.cantarStop(ana, 1, ['María', '']), /llena todas/);
  falla(() => mesa.cantarStop(ana, 1, ['María', 'Perro']), /empiecen por M/);
  falla(() => mesa.cantarStop(ana, 2, ['María', 'Mico']), /Ya cantaron/);
  mesa.escribir(beto, 1, ['Mario', '']);
  mesa.cantarStop(ana, 1, ['María', 'Mico']);
  assert.equal(mesa.estado, 'stop');
  assert.deepEqual(mesa.corte, { motivo: 'jugador', id: ana.id, nombre: 'Ana' });
  falla(() => mesa.cantarStop(beto, 1, ['Mario', 'Mula']), /Ya cantaron/);
  // Lo último que Beto alcanzó a teclear llega un instante después del stop.
  mesa.escribir(beto, 1, ['Mario', 'Mu']);
  mesa.recogeHasta = 0;
  falla(() => mesa.escribir(beto, 1, ['Mario', 'Mula']), /Ya no se puede/);
  assert.deepEqual(beto.hoja, ['Mario', 'Mu']);
  cerrar(mesa);
});

test('con 10 segundos más, los demás terminan de escribir después del stop', () => {
  const [mesa, ana, beto] = mesaCon('Ana', 'Beto');
  mesa.configurar({ columnas: ['Nombre', 'Animal'], gracia: 10, tiempo: 120 });
  mesa.empezar();
  mesa.pararLetra();
  mesa.letra = 'M';
  mesa.abrirHojas();
  mesa.cantarStop(ana, 1, ['María', 'Mico']);
  assert.equal(mesa.estado, 'escribir');
  assert.equal(mesa.enGracia, true);
  assert.ok(mesa.vistaHost().quedan <= 10_000);
  mesa.escribir(beto, 1, ['Mario', 'Mula']);
  falla(() => mesa.cantarStop(beto, 1, ['Mario', 'Mula']), /Ya cantaron/);
  mesa.parar('jugador');
  assert.equal(mesa.corte.nombre, 'Ana');
  cerrar(mesa);
});

test('el stop de última hora no alarga el tiempo', () => {
  const [mesa, ana] = escribiendo('M', ['Nombre', 'Animal'], 'Ana', 'Beto');
  mesa.gracia = 10;
  mesa.programar(4_000, () => {});
  mesa.cantarStop(ana, 1, ['María', 'Mico']);
  assert.ok(mesa.hasta - Date.now() <= 4_000);
  cerrar(mesa);
});

test('cuenta 100 por única, 50 por repetida y 0 por vacía o con otra letra', () => {
  const [mesa] = revisando('P', ['Animal', 'Lugar'], {
    Ana: ['Perro', 'La Paz'], Beto: ['  PÉRRO ', 'Pereira'], Caro: ['Pato', 'paz'], Dani: ['', 'Cali'], Eva: ['Gato', 'Pasto'],
  });
  assert.deepEqual(puntos(mesa), [50, 50, 100, 0, 0]);
  assert.deepEqual(motivos(mesa), ['repetida', 'repetida', 'unica', 'vacia', 'letra']);
  assert.deepEqual(puntos(mesa, 1), [50, 100, 50, 0, 100]);
});

test('solo quien frenó la ruleta anula respuestas y pasa las columnas', () => {
  const [mesa, ana, beto, caro] = revisando('P', ['Animal', 'Cosa'], { Ana: ['Pin', ''], Beto: ['Pin', ''], Caro: ['Pato', 'Pala'] });
  mesa.turnoDe = caro.id;
  assert.deepEqual([mesa.vistaJugador(caro).yo.revisa, mesa.vistaJugador(ana).yo.revisa, mesa.vistaHost().revisa], [true, false, 'Caro']);
  falla(() => mesa.votar(beto, 0, ana.id, true), /la revisa Caro/);
  falla(() => mesa.mirar(1, beto), /la revisa Caro/);
  falla(() => mesa.cerrarRonda(beto), /la revisa Caro/);
  mesa.votar(caro, 0, ana.id, true);
  mesa.votar(caro, 0, ana.id, true);
  // Un solo voto anula, y la repetida que queda sola pasa a única.
  assert.deepEqual(motivos(mesa), ['anulada', 'unica', 'unica']);
  assert.deepEqual(puntos(mesa), [0, 100, 100]);
  mesa.votar(caro, 0, ana.id, false);
  assert.deepEqual(puntos(mesa), [50, 50, 100]);
  falla(() => mesa.votar(caro, 0, caro.id, true), /la revisa el host/);
  falla(() => mesa.votar(caro, 1, ana.id, true), /ya se revisó/);
  mesa.mirar(1, caro);
  falla(() => mesa.votar(caro, 1, ana.id, true), /no existe/);
  mesa.mirar(0);
  mesa.mirar(1, caro);
  mesa.cerrarRonda(caro);
  assert.equal(mesa.estado, 'puntos');
});

test('si quien revisa sale de la mesa, sigue el host', () => {
  const [mesa, ana, beto] = revisando('P', ['Animal', 'Cosa'], { Ana: ['Pin', ''], Beto: ['Pato', ''] });
  mesa.turnoDe = ana.id;
  mesa.quitar(ana.id);
  assert.equal(mesa.vistaHost().revisa, null);
  falla(() => mesa.mirar(1, beto), /la revisa el host/);
  mesa.mirar(1);
  mesa.cerrarRonda();
  assert.equal(mesa.estado, 'puntos');
});

test('el host tiene la última palabra', () => {
  const [mesa, ana, beto, caro] = revisando('M', ['Fruta', 'Cosa'], { Ana: ['Mango', ''], Beto: ['Mangos', ''], Caro: ['Pera', ''] });
  assert.deepEqual(puntos(mesa), [100, 100, 0]);
  mesa.fallar(ana.id, 50);
  mesa.fallar(beto.id, 50);
  mesa.fallar(caro.id, 100);
  assert.deepEqual(puntos(mesa), [50, 50, 100]);
  mesa.fallar(beto.id, 0);
  mesa.fallar(caro.id, null);
  assert.deepEqual(puntos(mesa), [50, 0, 0]);
  falla(() => mesa.fallar(ana.id, 75), /puntaje/);
  falla(() => mesa.fallar('nadie', 0), /no juega/);
});

test('los puntos se suman por ronda y se puede volver a la revisión', () => {
  const [mesa, ana, beto] = revisando('M', ['Fruta', 'Cosa'], { Ana: ['Mango', 'Mesa'], Beto: ['Mora', 'Mesa'] });
  mesa.mirar(1);
  mesa.cerrarRonda();
  assert.deepEqual(mesa.posiciones().map((p) => [p.nombre, p.puntos, p.puesto]), [['Ana', 150, 1], ['Beto', 150, 1]]);
  mesa.volver();
  mesa.fallar(beto.id, 0);
  mesa.cerrarRonda();
  // «Mesa» de Beto no vale y la de Ana queda única.
  assert.deepEqual(mesa.posiciones().map((p) => [p.nombre, p.puntos, p.puesto]), [['Ana', 200, 1], ['Beto', 100, 2]]);
  mesa.seguir();
  assert.equal(mesa.ronda, 2);
  assert.deepEqual([ana.hoja, beto.hoja], [['', ''], ['', '']]);
  cerrar(mesa);
});

test('quien llega en la revisión espera la ronda siguiente', () => {
  const [mesa] = revisando('M', ['Fruta', 'Cosa'], { Ana: ['Mango', ''], Beto: ['Mora', ''] });
  const caro = mesa.entrar('Caro');
  assert.equal(caro.juega, false);
  assert.equal(mesa.calificar(0).length, 2);
  falla(() => mesa.votar(caro, 0, mesa.jugando()[0].id, true), /la revisa/);
  mesa.cerrarRonda();
  assert.equal(mesa.posiciones().find((p) => p.nombre === 'Caro').puntos, 0);
  mesa.seguir();
  assert.equal(caro.juega, true);
  cerrar(mesa);
});

test('la partida termina en la última ronda, admite una más y vuelve a empezar', () => {
  const [mesa, ana] = mesaCon('Ana', 'Beto');
  mesa.configurar({ columnas: ['Fruta', 'Cosa'], rondas: 3 });
  mesa.empezar();
  for (let r = 1; r <= 3; r++) {
    assert.equal(mesa.ronda, r);
    mesa.pararLetra(); mesa.abrirHojas(); mesa.parar('host'); mesa.revisar(); mesa.cerrarRonda(); mesa.seguir();
  }
  assert.equal(mesa.estado, 'final');
  mesa.otraRonda();
  assert.deepEqual([mesa.estado, mesa.ronda, mesa.rondas], ['turno', 4, 4]);
  mesa.nuevaPartida();
  assert.deepEqual([mesa.estado, mesa.ronda, mesa.rondas, mesa.usadas.length, ana.rondas.length, mesa.jugadores.size], ['sala', 0, 5, 0, 0, 2]);
  mesa.reiniciarTodo();
  assert.equal(mesa.jugadores.size, 0);
});

test('los momentos avanzan solos', async () => {
  const mesa = new Mesa({ pausas: { turno: 20, letra: 20, recoger: 10, stop: 20 } });
  ['Ana', 'Beto'].forEach((n) => { mesa.entrar(n).conexiones = 1; });
  mesa.empezar();
  await esperar(80);
  assert.equal(mesa.estado, 'escribir');
  assert.ok(mesa.letra);
  mesa.programar(20, () => mesa.parar('tiempo'));
  await esperar(80);
  assert.equal(mesa.estado, 'revision');
  assert.equal(mesa.corte.motivo, 'tiempo');
});

test('los demás no ven las respuestas antes de la revisión, ni las columnas que faltan', () => {
  const [mesa, ana, beto] = escribiendo('M', ['Fruta', 'Cosa'], 'Ana', 'Beto');
  mesa.escribir(ana, 1, ['Mango', 'Martillo']);
  for (const vista of [mesa.vistaHost(), mesa.vistaJugador(beto)]) assert.doesNotMatch(JSON.stringify(vista), /Mango|Martillo/);
  mesa.parar('host');
  mesa.revisar();
  for (const vista of [mesa.vistaHost(), mesa.vistaJugador(beto)]) {
    assert.match(JSON.stringify(vista), /Mango/);
    assert.doesNotMatch(JSON.stringify(vista), /Martillo/);
    assert.doesNotMatch(JSON.stringify(vista), new RegExp(`${ana.clave}|${beto.clave}`));
  }
});

test('el respaldo conserva lo escrito y retoma el reloj', () => {
  const [mesa, ana] = escribiendo('M', ['Fruta', 'Cosa'], 'Ana', 'Beto');
  mesa.programar(60_000, () => {});
  mesa.escribir(ana, 1, ['Mango', '']);
  const copia = new Mesa({ pausas: LENTAS });
  copia.restaurar(JSON.parse(JSON.stringify(mesa.aJSON())));
  cerrar(mesa);
  assert.equal(copia.estado, 'escribir');
  assert.deepEqual(copia.porClave(ana.clave).hoja, ['Mango', '']);
  assert.ok(copia.vistaHost().quedan > 50_000);
  copia.cantarStop(copia.porClave(ana.clave), 1, ['Mango', 'Mesa']);
  assert.equal(copia.estado, 'stop');
  cerrar(copia);
});

test('si se va quien tenía el turno, la mesa sigue', () => {
  const [mesa, ...gente] = mesaCon('Ana', 'Beto', 'Caro');
  mesa.empezar();
  mesa.quitar(gente.find((j) => j.id === mesa.turnoDe).id);
  assert.equal(mesa.vistaHost().turno, null);
  mesa.pararLetra();
  assert.equal(mesa.estado, 'letra');
  cerrar(mesa);
});
