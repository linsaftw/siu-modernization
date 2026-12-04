/**
 * Errores de dominio del catalogo, traducidos a RFC 9457 (ProblemDetail) como en el backend Java:
 *   { "type": "about:blank", "title": "<titulo>", "status": <n>, "detail": "<detalle>" }
 * con Content-Type application/problem+json.
 */

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';


/** ProblemDetail como lo serializa Spring: sin "type" (about:blank se omite) y con "instance" (ruta). */
export interface ProblemBody {
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly instance?: string;
}

/**
 * Validacion de bean (@Valid / JSON invalido / tipo de parametro): en Java no pasa por
 * CatalogoExceptionHandler sino por el manejador por defecto de Spring (timestamp, status, error, path).
 */
export class ValidacionBeanError extends Error {
  readonly statusCode = 400;
  constructor(detalle: string) {
    super(detalle);
    this.name = 'ValidacionBeanError';
  }
}

export function validacionBean(detalle: string): ValidacionBeanError {
  return new ValidacionBeanError(detalle);
}

export class CatalogoError extends Error {
  readonly statusCode: number;
  readonly titulo: string;

  constructor(statusCode: number, titulo: string, detalle: string) {
    super(detalle);
    this.name = 'CatalogoError';
    this.statusCode = statusCode;
    this.titulo = titulo;
  }
}

export function noEncontrado(entidad: string, id: number | string): CatalogoError {
  return new CatalogoError(404, 'No encontrado', `${entidad} ${id} no existe`);
}

export function conflicto(detalle: string): CatalogoError {
  return new CatalogoError(409, 'Conflicto', detalle);
}

export function solicitudInvalida(detalle: string): CatalogoError {
  return new CatalogoError(400, 'Solicitud invalida', detalle);
}

export function prohibido(detalle: string): CatalogoError {
  return new CatalogoError(403, 'Prohibido', detalle);
}

export function reglaDeNegocio(detalle: string): CatalogoError {
  return new CatalogoError(422, 'Regla de negocio', detalle);
}

export function problemaDe(error: CatalogoError, instance?: string): ProblemBody {
  return {
    title: error.titulo,
    status: error.statusCode,
    detail: error.message,
    ...(instance !== undefined ? { instance } : {}),
  };
}
