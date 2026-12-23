import { randomInt } from 'node:crypto';

export { claveDe, empiezaCon, plano } from './publico/texto.js';

export const CLASICAS = ['Nombre', 'Apellido', 'Ciudad o país', 'Animal', 'Fruta o verdura', 'Cosa', 'Color'];
export const CATEGORIAS = [
  ...CLASICAS, 'Comida', 'Profesión', 'Marca', 'Parte del cuerpo', 'Famoso', 'Película o serie', 'Canción', 'Deporte', 'Excusa para faltar',
];

const ABECEDARIO = [...'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'];
const DIFICILES = [...'KÑQWXYZ'];
export const FACILES = ABECEDARIO.filter((l) => !DIFICILES.includes(l));
export const bolsa = (conDificiles) => (conDificiles ? ABECEDARIO : FACILES);

export function sacarLetra(usadas, conDificiles) {
  const todas = bolsa(conDificiles);
  const nuevas = todas.filter((l) => !usadas.includes(l));
  const quedan = nuevas.length ? nuevas : todas.filter((l) => l !== usadas.at(-1));
  return quedan[randomInt(quedan.length)];
}
