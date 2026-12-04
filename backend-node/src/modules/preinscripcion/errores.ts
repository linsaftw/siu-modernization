/**
 * Errores del modulo preinscripcion (port de PreinscripcionErrores.java y de
 * PreinscripcionControladorAdvice.java). Respuesta ProblemDetail de Spring: detail, instance
 * (path de la solicitud), status, title, sin `type` (Spring omite about:blank) y las
 * propiedades extra del baseline: versionActual (409) y errores (422).
 *
 * Los 400 de framework (cuerpo ilegible, UUID de path, @Valid) no tienen handler en el advice
 * Java: Spring responde su error por defecto {timestamp, status, error, path}, application/json.
 *
 * Mismo 404 para inexistente y ajeno: no se revela si el borrador existe.
 */
import { STATUS_CODES } from 'node:http';

export const CONTENT_TYPE_PROBLEM = 'application/problem+json';
export const CONTENT_TYPE_JSON = 'application/json';

export interface PreinscripcionProblem {
  readonly detail: string;
  readonly instance: string;
  readonly status: number;
  readonly title: string;
  readonly [propiedad: string]: unknown;
}

export interface CuerpoErrorPorDefecto {
  readonly timestamp: string;
  readonly status: number;
  readonly error: string;
  readonly path: string;
}

export class PreinscripcionError extends Error {
  readonly estado: number;
  readonly titulo: string;
  readonly extra: Readonly<Record<string, unknown>>;
  readonly porDefecto: boolean;

  constructor(estado: number, titulo: string, mensaje: string, extra: Record<string, unknown> = {},
    porDefecto = false) {
    super(mensaje);
    this.name = 'PreinscripcionError';
    this.estado = estado;
    this.titulo = titulo;
    this.extra = extra;
    this.porDefecto = porDefecto;
  }
}

export function noAutenticada(): PreinscripcionError {
  return new PreinscripcionError(401, 'No autenticado', 'Debe iniciar sesión para continuar.');
}

/** No existe, o no pertenece al titular autenticado. */
export function noEncontrada(): PreinscripcionError {
  return new PreinscripcionError(404, 'No encontrado', 'No se encontró la preinscripción solicitada.');
}

export function versionDesactualizada(versionActual: number): PreinscripcionError {
  return new PreinscripcionError(409, 'Versión desactualizada',
    'El borrador cambió en otra sesión. Recárguelo antes de guardar.', { versionActual });
}

export function conflicto(mensaje: string): PreinscripcionError {
  return new PreinscripcionError(409, 'Conflicto', mensaje);
}

/** Respaldo de los indices unicos y CHECK (carrera de envio doble): conflicto, no 500. */
export function conflictoDeIntegridad(): PreinscripcionError {
  return conflicto('Ya existe una preinscripción para este período y programa.');
}

export function validacion(errores: Readonly<Record<string, string>>): PreinscripcionError {
  return new PreinscripcionError(422, 'Datos inválidos', 'Hay campos con errores.', { errores });
}

/** 400 de framework (cuerpo, UUID de path, @Valid): error por defecto de Spring. */
export function errorValidacion(): PreinscripcionError {
  return new PreinscripcionError(400, 'Bad Request', 'Invalid request content.', {}, true);
}

/** Error de framework sin handler: error por defecto de Spring con el status recibido. */
export function errorPorDefecto(estado: number): PreinscripcionError {
  return new PreinscripcionError(estado, STATUS_CODES[estado] ?? 'Error', 'Error por defecto', {}, true);
}

/** `instance` es el path de la solicitud (sin query), como lo completa Spring. */
export function problemaDe(error: PreinscripcionError, instance: string): PreinscripcionProblem {
  return {
    detail: error.message,
    instance,
    status: error.estado,
    title: error.titulo,
    ...error.extra,
  };
}

export function cuerpoPorDefecto(error: PreinscripcionError, path: string): CuerpoErrorPorDefecto {
  return {
    timestamp: new Date().toISOString(),
    status: error.estado,
    error: error.titulo,
    path,
  };
}
