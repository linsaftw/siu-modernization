/**
 * Errores de dominio del catalogo, traducidos a RFC 9457 (ProblemDetail) como en el backend Java:
 *   { "type": "about:blank", "title": "<titulo>", "status": <n>, "detail": "<detalle>" }
 * con Content-Type application/problem+json.
 */
export const PROBLEM_CONTENT_TYPE = 'application/problem+json';
export class CatalogoError extends Error {
    statusCode;
    titulo;
    constructor(statusCode, titulo, detalle) {
        super(detalle);
        this.name = 'CatalogoError';
        this.statusCode = statusCode;
        this.titulo = titulo;
    }
}
export function noEncontrado(entidad, id) {
    return new CatalogoError(404, 'No encontrado', `${entidad} ${id} no existe`);
}
export function conflicto(detalle) {
    return new CatalogoError(409, 'Conflicto', detalle);
}
export function solicitudInvalida(detalle) {
    return new CatalogoError(400, 'Solicitud invalida', detalle);
}
export function prohibido(detalle) {
    return new CatalogoError(403, 'Prohibido', detalle);
}
export function reglaDeNegocio(detalle) {
    return new CatalogoError(422, 'Regla de negocio', detalle);
}
export function problemaDe(error) {
    return { type: 'about:blank', title: error.titulo, status: error.statusCode, detail: error.message };
}
//# sourceMappingURL=problema.js.map