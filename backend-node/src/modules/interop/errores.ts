/**
 * Errores del modulo interop con el mismo cuerpo que InteropController.java: {"error": ..., "detalle": ...}.
 * Mapeo: IllegalArgumentException -> 400 entrada_invalida; NoSuchElementException -> 404 no_encontrado;
 * carga manual deshabilitada -> 403.
 */
export class InteropError extends Error {
  readonly statusCode: number;
  readonly error: string;
  readonly detalle: string;

  constructor(statusCode: number, error: string, detalle: string) {
    super(detalle);
    this.name = 'InteropError';
    this.statusCode = statusCode;
    this.error = error;
    this.detalle = detalle;
  }
}

export function interopError(statusCode: number, error: string, detalle: string): InteropError {
  return new InteropError(statusCode, error, detalle);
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
