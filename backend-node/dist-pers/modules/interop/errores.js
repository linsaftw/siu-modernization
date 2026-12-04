/**
 * Errores del modulo interop con el mismo cuerpo que InteropController.java: {"error": ..., "detalle": ...}.
 * Mapeo: IllegalArgumentException -> 400 entrada_invalida; NoSuchElementException -> 404 no_encontrado;
 * carga manual deshabilitada -> 403.
 */
export class InteropError extends Error {
    statusCode;
    error;
    detalle;
    /** true = fallo de Bean Validation de Spring: el oraculo responde su cuerpo por defecto, no {error,detalle}. */
    validacionSpring;
    constructor(statusCode, error, detalle, validacionSpring = false) {
        super(detalle);
        this.name = 'InteropError';
        this.statusCode = statusCode;
        this.error = error;
        this.detalle = detalle;
        this.validacionSpring = validacionSpring;
    }
}
export function interopError(statusCode, error, detalle) {
    return new InteropError(statusCode, error, detalle);
}
/** 400 de @Valid / @Pattern / @Min / JSON no legible: mismo cuerpo que el oraculo (ver cuerpoSpring). */
export function errorValidacionSpring(detalle) {
    return new InteropError(400, 'Bad Request', detalle, true);
}
/** Cuerpo por defecto de Spring Boot (sin message ni trace, como el oraculo). */
export function cuerpoSpring(error, path) {
    return { timestamp: new Date().toISOString(), status: error.statusCode, error: error.error, path };
}
export function noEncontrado(que) {
    return interopError(404, 'no_encontrado', `${que} no existe`);
}
export function cuerpoError(error) {
    return { error: error.error, detalle: error.detalle };
}
//# sourceMappingURL=errores.js.map