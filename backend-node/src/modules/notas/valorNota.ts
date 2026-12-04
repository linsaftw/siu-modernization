/**
 * Parseo y formato de notas (port de ValorNota.java). Acepta coma (es-AR) o punto como separador
 * decimal; no acepta separadores de miles, notacion cientifica ni mas decimales que la escala.
 */
import { Decimal } from './decimal.js';
import { errorNotas } from './errores.js';

export interface EscalaValores {
  readonly minimo: Decimal;
  readonly maximo: Decimal;
  readonly decimales: number;
}

const FORMATO = /^\d{1,4}([.,]\d{1,4})?$/;

export function parsearNota(crudo: string | null | undefined, escala: EscalaValores): Decimal {
  if (crudo === null || crudo === undefined || crudo.trim() === '') {
    throw errorNotas(400, 'NOTA_VACIA', 'La nota no puede estar vacia.');
  }
  const limpio = crudo.trim();
  if (!FORMATO.test(limpio)) {
    throw errorNotas(400, 'NOTA_FORMATO',
      'Formato invalido: use digitos con coma o punto decimal, por ejemplo 7,5 o 7.50.');
  }
  let valor = Decimal.parse(limpio.replace(',', '.'));
  if (valor.escalaSinCeros() > escala.decimales) {
    throw errorNotas(400, 'NOTA_DECIMALES', `La escala admite hasta ${escala.decimales} decimales.`);
  }
  valor = valor.setScale(escala.decimales);
  if (valor.compareTo(escala.minimo) < 0 || valor.compareTo(escala.maximo) > 0) {
    throw errorNotas(400, 'NOTA_FUERA_DE_RANGO',
      `La nota debe estar entre ${formatearNota(escala.minimo, escala.decimales, false)} y `
      + `${formatearNota(escala.maximo, escala.decimales, false)}.`);
  }
  return valor;
}

/** Formatea con los decimales de la escala; coma=true usa coma decimal. */
export function formatearNota(valor: Decimal, decimales: number, coma: boolean): string {
  const texto = valor.setScale(decimales).toPlainString();
  return coma ? texto.replace('.', ',') : texto;
}
