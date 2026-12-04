/**
 * Lectura y validacion de cuerpos, query y parametros de ruta de la API araucano (port de los
 * DTOs de AraucanoDto.java y de la conversion que hace Spring). Errores como AraucanoError (400).
 */
import { AraucanoError, CODIGOS_ERROR } from './dominio.js';

export const CODIGO_CUERPO = 'ARAU-400-CUERPO';
export const CODIGO_ID = 'ARAU-400-ID';

function cuerpoInvalido(): AraucanoError {
  return new AraucanoError(400, CODIGO_CUERPO,
    'El cuerpo de la solicitud no tiene el formato esperado.',
    'Enviar un JSON con los campos documentados en docs/node/routes.tsv.');
}

export interface CuerpoCatalogo {
  readonly nombre: string | null;
  readonly activo: boolean | null;
}

/** Cuerpo de PUT instituciones/titulos. Sin cuerpo: nombre y activo nulos (el servicio decide). */
export function leerCuerpoCatalogo(cuerpo: unknown, campoActivo: 'activa' | 'activo'): CuerpoCatalogo {
  if (cuerpo === undefined || cuerpo === null) {
    return { nombre: null, activo: null };
  }
  if (typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    throw cuerpoInvalido();
  }
  const o = cuerpo as Record<string, unknown>;
  const nombre = o['nombre'];
  const activo = o[campoActivo];
  if (nombre !== undefined && nombre !== null && typeof nombre !== 'string') {
    throw cuerpoInvalido();
  }
  if (activo !== undefined && activo !== null && typeof activo !== 'boolean') {
    throw cuerpoInvalido();
  }
  return {
    nombre: typeof nombre === 'string' ? nombre : null,
    activo: typeof activo === 'boolean' ? activo : null,
  };
}

export interface CuerpoExportacion {
  /** null si el campo falta: el servicio responde ARAU-400-ARCHIVOS. */
  readonly archivos: readonly unknown[] | null;
  readonly codificacion: string | null;
  readonly institucion: string | null;
}

export function leerCuerpoExportacion(cuerpo: unknown): CuerpoExportacion {
  if (cuerpo === undefined || cuerpo === null) {
    return { archivos: null, codificacion: null, institucion: null };
  }
  if (typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    throw cuerpoInvalido();
  }
  const o = cuerpo as Record<string, unknown>;
  const archivos = o['archivos'];
  const codificacion = o['codificacion'];
  const institucion = o['institucion'];
  if (archivos !== undefined && archivos !== null && !Array.isArray(archivos)) {
    throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_ARCHIVOS,
      "El campo 'archivos' debe ser una lista de números.",
      "Enviar 'archivos' como lista de 0, 1, 2, 3 o 13.");
  }
  if (codificacion !== undefined && codificacion !== null && typeof codificacion !== 'string') {
    throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_CODIFICACION,
      "El campo 'codificacion' debe ser texto.",
      'Usar UTF-8 o ISO-8859-1.');
  }
  if (institucion !== undefined && institucion !== null && typeof institucion !== 'string') {
    throw cuerpoInvalido();
  }
  return {
    archivos: Array.isArray(archivos) ? archivos : null,
    codificacion: typeof codificacion === 'string' ? codificacion : null,
    institucion: typeof institucion === 'string' ? institucion : null,
  };
}

/** Parametro de query entero: ausente usa el defecto; mal formado responde 400. */
export function enteroQuery(valor: unknown, defecto: number): number {
  if (valor === undefined) {
    return defecto;
  }
  if (typeof valor === 'string' && /^-?\d+$/.test(valor)) {
    return Number(valor);
  }
  throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_PAGINA,
    `Paginación inválida: ${String(valor)}`,
    'Usar page >= 0 y 1 <= limit <= 200.');
}

/** Query de texto: si se repite, Spring une los valores con coma; aqui se toma tal cual. */
export function textoQuery(valor: unknown): string | undefined {
  if (valor === undefined) {
    return undefined;
  }
  if (Array.isArray(valor)) {
    return valor.map(String).join(',');
  }
  return typeof valor === 'string' ? valor : undefined;
}

/** Id de exportacion en la ruta: entero positivo. */
export function idRuta(valor: string): number {
  if (!/^\d+$/.test(valor) || Number(valor) > Number.MAX_SAFE_INTEGER) {
    throw new AraucanoError(400, CODIGO_ID,
      `Identificador inválido: '${valor}'`,
      'Usar el id numérico devuelto por la exportación.');
  }
  return Number(valor);
}

/** Año de la ruta: no numerico se convierte en NaN y lo rechaza validarPeriodo (400 ARAU-400-PERIODO). */
export function anioRuta(valor: string): number {
  return /^-?\d+$/.test(valor) ? Number(valor) : Number.NaN;
}
