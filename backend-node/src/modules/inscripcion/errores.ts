/**
 * Errores del modulo inscripcion. El baseline Java responde ProblemDetail (RFC 9457) con
 * title = codigo, detail = mensaje y la propiedad "codigo"; se preserva ese cuerpo tal cual
 * (ADR 0016, punto 11). Orden de claves y `instance` como Spring: detail, instance, status,
 * title, codigo (sin `type`).
 *
 * Los errores de Spring sin handler del modulo (cuerpo ilegible, UUID de path mal formado,
 * validacion de @Valid) no pasan por InscripcionErrores: Spring responde su error por defecto
 * {timestamp, status, error, path} con Content-Type application/json. Eso es `porDefecto`.
 */
import { STATUS_CODES } from 'node:http';

export interface InscripcionProblem {
  readonly detail: string;
  readonly instance: string;
  readonly status: number;
  readonly title: string;
  readonly codigo: string;
}

export interface CuerpoErrorPorDefecto {
  readonly timestamp: string;
  readonly status: number;
  readonly error: string;
  readonly path: string;
}

export class InscripcionError extends Error {
  readonly estado: number;
  readonly codigo: string;
  readonly porDefecto: boolean;

  constructor(estado: number, codigo: string, mensaje: string, porDefecto = false) {
    super(mensaje);
    this.name = 'InscripcionError';
    this.estado = estado;
    this.codigo = codigo;
    this.porDefecto = porDefecto;
  }
}

/** 400 de framework (cuerpo, UUID de path, @Valid): error por defecto de Spring. */
export function errorValidacion(): InscripcionError {
  return new InscripcionError(400, 'Bad Request', 'Invalid request content.', true);
}

/** Error no controlado o de framework sin mensaje de negocio: error por defecto de Spring. */
export function errorPorDefecto(estado: number): InscripcionError {
  return new InscripcionError(estado, STATUS_CODES[estado] ?? 'Error', 'Error por defecto', true);
}

export function problemaDe(error: InscripcionError, instance: string): InscripcionProblem {
  return {
    detail: error.message,
    instance,
    status: error.estado,
    title: error.codigo,
    codigo: error.codigo,
  };
}

export function cuerpoPorDefecto(error: InscripcionError, path: string): CuerpoErrorPorDefecto {
  return {
    timestamp: new Date().toISOString(),
    status: error.estado,
    error: error.codigo,
    path,
  };
}

/** Cabeceras adicionales del error: 503 por bloqueo lleva Retry-After: 2. */
export function cabecerasDe(error: InscripcionError): Record<string, string> {
  return error.estado === 503 ? { 'retry-after': '2' } : {};
}

export const CONTENT_TYPE_PROBLEM = 'application/problem+json';
export const CONTENT_TYPE_JSON = 'application/json';
