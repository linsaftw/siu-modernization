/**
 * Errores del modulo preinscripcion (port de PreinscripcionErrores.java y de
 * PreinscripcionControladorAdvice.java). Respuesta problem+json con type/title/status/detail y las
 * propiedades extra del baseline: versionActual (409) y errores (422).
 *
 * Mismo 404 para inexistente y ajeno: no se revela si el borrador existe.
 */
export const CONTENT_TYPE_PROBLEM = 'application/problem+json';
export class PreinscripcionError extends Error {
    estado;
    titulo;
    extra;
    constructor(estado, titulo, mensaje, extra = {}) {
        super(mensaje);
        this.name = 'PreinscripcionError';
        this.estado = estado;
        this.titulo = titulo;
        this.extra = extra;
    }
}
export function noAutenticada() {
    return new PreinscripcionError(401, 'No autenticado', 'Debe iniciar sesión para continuar.');
}
/** No existe, o no pertenece al titular autenticado. */
export function noEncontrada() {
    return new PreinscripcionError(404, 'No encontrado', 'No se encontró la preinscripción solicitada.');
}
export function versionDesactualizada(versionActual) {
    return new PreinscripcionError(409, 'Versión desactualizada', 'El borrador cambió en otra sesión. Recárguelo antes de guardar.', { versionActual });
}
export function conflicto(mensaje) {
    return new PreinscripcionError(409, 'Conflicto', mensaje);
}
/** Respaldo de los indices unicos y CHECK (carrera de envio doble): conflicto, no 500. */
export function conflictoDeIntegridad() {
    return conflicto('Ya existe una preinscripción para este período y programa.');
}
export function validacion(errores) {
    return new PreinscripcionError(422, 'Datos inválidos', 'Hay campos con errores.', { errores });
}
/** 400 de validacion de cuerpo o path, con la forma que emite Spring. */
export function errorValidacion() {
    return new PreinscripcionError(400, 'Bad Request', 'Invalid request content.');
}
export function problemaDe(error) {
    return {
        type: 'about:blank',
        title: error.titulo,
        status: error.estado,
        detail: error.message,
        ...error.extra,
    };
}
//# sourceMappingURL=errores.js.map