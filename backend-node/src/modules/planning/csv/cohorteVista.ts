import { calcularRetencion, type FilaCohorte, type ResultadoRetencion } from '../calculo/retencion.js';
import { K_SUPRESION } from '../informes/supresion.js';

export interface VistaRetencion extends Omit<ResultadoRetencion, 'ratio' | 'porcentaje'> {
  readonly ratio: number | null;
  readonly porcentaje: string | null;
  /** 'K_MINIMO' si el denominador es menor que k: no se publica ratio. null si se publica. */
  readonly supresion: 'K_MINIMO' | null;
}

/** Retencion publicable: grupos con menos de K elegibles no exponen ratio ni porcentaje. */
export function vistaRetencion(filas: readonly FilaCohorte[]): VistaRetencion {
  const r = calcularRetencion(filas);
  if (r.elegibles > 0 && r.elegibles < K_SUPRESION) {
    return { ...r, ratio: null, porcentaje: null, supresion: 'K_MINIMO' };
  }
  return { ...r, supresion: null };
}

const DIA_MS = 86_400_000;

function aMs(fecha: string): number {
  return Date.parse(`${fecha}T00:00:00Z`);
}

/** Obsoleto: el corte pedido supera la fecha del snapshot en mas de stale_after_days. */
export function esObsoleto(asOf: string, fechaSnapshot: string, staleAfterDays: number): boolean {
  return (aMs(asOf) - aMs(fechaSnapshot)) / DIA_MS > staleAfterDays;
}

export const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Fecha calendario real (rechaza 2027-02-30). */
export function fechaValida(f: string): boolean {
  if (!FECHA_ISO.test(f)) return false;
  const ms = aMs(f);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === f;
}
