/**
 * Documento demo de una orden (port de DocumentoPago.java). Texto canonico regenerado desde la orden
 * y el asiento; su SHA-256 se compara con el guardado (R-02). Sin valor fiscal.
 */
import { createHash } from 'node:crypto';
import { aDosDecimales } from './dinero.js';

export const AVISO_DOCUMENTO = 'DOCUMENTO DEMO SINTETICO - SIN VALOR FISCAL';

export interface DatosDocumento {
  readonly id: string;
  readonly referencia: string;
  readonly institucionCodigo: string;
  readonly concepto: string;
  readonly monto: string;
  readonly moneda: string;
  readonly estado: string;
}

export interface DocumentoPago {
  readonly numero: string;
  readonly estado: string;
  readonly texto: string;
  readonly sha256: string;
}

/** `acreditadoEn` ya formateado como ISO_INSTANT (o undefined si no hay asiento). */
export function construirDocumento(orden: DatosDocumento, acreditadoEn: string | undefined): DocumentoPago {
  const numero = `DOC-${orden.referencia}`;
  const texto = `${AVISO_DOCUMENTO}\n`
    + `numero=${numero}\n`
    + `orden=${orden.id}\n`
    + `referencia=${orden.referencia}\n`
    + `institucion=${orden.institucionCodigo}\n`
    + `concepto=${orden.concepto}\n`
    + `monto=${aDosDecimales(orden.monto)}\n`
    + `moneda=${orden.moneda}\n`
    + `estado=${orden.estado}\n`
    + `acreditado_en=${acreditadoEn ?? '-'}\n`;
  return { numero, estado: orden.estado, texto, sha256: sha256Hex(texto) };
}

export function sha256Hex(texto: string): string {
  return createHash('sha256').update(texto, 'utf8').digest('hex');
}
