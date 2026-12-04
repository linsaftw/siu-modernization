/**
 * Errores del modulo interop con el mismo cuerpo que InteropController.java: {"error": ..., "detalle": ...}.
 * Mapeo: IllegalArgumentException -> 400 entrada_invalida; NoSuchElementException -> 404 no_encontrado;
 * carga manual deshabilitada -> 403.
 */
export class InteropError extends Error {
    statusCode;
    error;
    detalle;
    constructor(statusCode, error, detalle) {
        super(detalle);
        this.name = 'InteropError';
        this.statusCode = statusCode;
        this.error = error;
        this.detalle = detalle;
    }
}
export function interopError(statusCode, error, detalle) {
    return new InteropError(statusCode, error, detalle);
}
export function noEncontrado(que) {
    return interopError(404, 'no_encontrado', `${que} no existe`);
}
export function cuerpoError(error) {
    return { error: error.error, detalle: error.detalle };
}
//# sourceMappingURL=errores.js.map