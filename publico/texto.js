// Lo usan el servidor y los celulares: así las dos partes juzgan igual.
const ARTICULO = /^(el|la|los|las|un|una|unos|unas) (?=.)/;

// La eñe es otra letra: se conserva mientras se quitan las tildes.
export const plano = (texto) => texto.toLowerCase().normalize('NFC').replaceAll('ñ', '\u0001')
  .normalize('NFD').replace(/\p{M}/gu, '').replaceAll('\u0001', 'ñ')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// «La Paz» vale con L y con P; si alguien abusa del artículo, la mesa lo anula.
export function empiezaCon(texto, letra) {
  const limpio = plano(texto);
  const inicial = letra.toLowerCase();
  return limpio.startsWith(inicial) || limpio.replace(ARTICULO, '').startsWith(inicial);
}

// Dos respuestas son la misma aunque cambien las mayúsculas, las tildes o el artículo.
export const claveDe = (texto) => plano(texto).replace(ARTICULO, '').replaceAll(' ', '');
