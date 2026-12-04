/**
 * Errores del modulo inscripcion. El baseline Java responde ProblemDetail (RFC 9457) con
 * title = codigo, detail = mensaje y la propiedad "codigo"; se preserva ese cuerpo tal cual
 * (ADR 0016, punto 11). Los errores de validacion de Spring (400 sin codigo de negocio)
 * se emiten como "Bad Request" / "Invalid request content.".
 */

export interface InscripcionProblem {
  readonly type: 'about:blank';
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly codigo: string;
}

export class InscripcionError extends Error {
  readonly estado: number;
  readonly codigo: string;

  constructor(estado: number, codigo: string, mensaje: string) {
    super(mensaje);
    this.name = 'InscripcionError';
    this.estado = estado;
    this.codigo = codigo;
  }
}

/** 400 de validacion de cuerpo o query, con la forma de ProblemDetail que emite Spring. */
export function errorValidacion(): InscripcionError {
  return new InscripcionError(400, 'Bad Request', 'Invalid request content.');
}

export function problemaDe(error: InscripcionError): InscripcionProblem {
  return {
    type: 'about:blank',
    title: error.codigo,
    status: error.estado,
    detail: error.message,
    codigo: error.codigo,
  };
}

/** Cabeceras adicionales del error: 503 por bloqueo lleva Retry-After: 2. */
export function cabecerasDe(error: InscripcionError): Record<string, string> {
  return error.estado === 503 ? { 'retry-after': '2' } : {};
}

export const CONTENT_TYPE_PROBLEM = 'application/problem+json';
