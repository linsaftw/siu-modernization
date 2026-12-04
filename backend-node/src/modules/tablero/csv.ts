/**
 * CSV RFC 4180 del tablero (port de TableroCsv.java). Suprimidos: celdas vacias y columna suprimido.
 * Las dimensiones de texto que empiezan con = + - @ TAB o CR se neutralizan con apostrofe contra inyeccion de
 * formulas. Las metricas decimales llegan como texto de escala fija y se escriben tal cual.
 */
import type { FilaSalida, Valor } from './agregacion.js';

const PELIGROSOS = '=+-@\t\r';

export function celdaTexto(valor: string): string {
  const neutralizado = valor.length === 0 || !PELIGROSOS.includes(valor.charAt(0)) ? valor : `'${valor}`;
  return escapar(neutralizado);
}

function celdaValor(valor: Valor | boolean): string {
  if (valor === null) {
    return '';
  }
  return escapar(String(valor));
}

function escapar(texto: string): string {
  if (/[",\r\n]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

export function generarCsv(
  dimensiones: readonly string[],
  metricas: readonly string[],
  filas: readonly FilaSalida[],
): string {
  const lineas: string[] = [[...dimensiones, ...metricas, 'suprimido'].map(escapar).join(',')];
  for (const fila of filas) {
    const celdas: string[] = [];
    for (const dim of dimensiones) {
      celdas.push(celdaTexto(fila.dimensiones[dim] ?? ''));
    }
    for (const metrica of metricas) {
      celdas.push(celdaValor(fila.metricas[metrica] ?? null));
    }
    celdas.push(celdaValor(fila.suprimido));
    lineas.push(celdas.join(','));
  }
  return lineas.map((l) => `${l}\r\n`).join('');
}
