/**
 * Errores de dominio del catalogo, traducidos a RFC 9457 (ProblemDetail) como en el backend Java:
 *   { "type": "about:blank", "title": "<titulo>", "status": <n>, "detail": "<detalle>" }
 * con Content-Type application/problem+json.
 */

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

export interface ProblemBody {
  readonly type: 'about:blank';
  readonly title: string;
  readonly status: number;
  readonly detail: string;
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

export function problemaDe(error: CatalogoError): ProblemBody {
  return { type: 'about:blank', title: error.titulo, status: error.statusCode, detail: error.message };
}
