/**
 * Errores del modulo interop con el mismo cuerpo que InteropController.java: {"error": ..., "detalle": ...}.
 * Mapeo: IllegalArgumentException -> 400 entrada_invalida; NoSuchElementException -> 404 no_encontrado;
 * carga manual deshabilitada -> 403.
 */
export class InteropError extends Error {
  readonly statusCode: number;
  readonly error: string;
  readonly detalle: string;
  /** true = fallo de Bean Validation de Spring: el oraculo responde su cuerpo por defecto, no {error,detalle}. */
  readonly validacionSpring: boolean;

  constructor(statusCode: number, error: string, detalle: string, validacionSpring = false) {
    super(detalle);
    this.name = 'InteropError';
    this.statusCode = statusCode;
    this.error = error;
    this.detalle = detalle;
    this.validacionSpring = validacionSpring;
  }
}

export function interopError(statusCode: number, error: string, detalle: string): InteropError {
  return new InteropError(statusCode, error, detalle);
}

/** 400 de @Valid / @Pattern / @Min / JSON no legible: mismo cuerpo que el oraculo (ver cuerpoSpring). */
export function errorValidacionSpring(detalle: string): InteropError {
  return new InteropError(400, 'Bad Request', detalle, true);
}

export interface CuerpoSpringError {
  readonly timestamp: string;
  readonly status: number;
  readonly error: string;
  readonly path: string;
}

/** Cuerpo por defecto de Spring Boot (sin message ni trace, como el oraculo). */
export function cuerpoSpring(error: InteropError, path: string): CuerpoSpringError {
  return { timestamp: new Date().toISOString(), status: error.statusCode, error: error.error, path };
}

export function noEncontrado(que: string): InteropError {
  return interopError(404, 'no_encontrado', `${que} no existe`);
}

export interface InteropErrorBody {
  readonly error: string;
  readonly detalle: string;
}

export function cuerpoError(error: InteropError): InteropErrorBody {
  return { error: error.error, detalle: error.detalle };
}
