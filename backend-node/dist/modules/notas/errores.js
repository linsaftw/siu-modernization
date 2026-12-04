/**
 * Errores del modulo notas (port de NotasException, NotasExceptionHandler y los errores de
 * Spring que el handler traduce). Respuesta RFC 9457 application/problem+json:
 *   type:   urn:demo:notas:<codigo en minusculas, _ -> ->  (about:blank en errores genericos)
 *   title:  frase estandar del status (Bad Request, Conflict...)
 *   status, detail (mensaje), codigo, y campos[] en VALIDACION.
 */
export const CONTENT_TYPE_PROBLEM = 'application/problem+json';
const FRASES = {
    400: 'Bad Request',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'Not Found',
    409: 'Conflict',
    500: 'Internal Server Error',
};
export class NotasError extends Error {
    estado;
    codigo;
    campos;
    constructor(estado, codigo, mensaje, campos) {
        super(mensaje);
        this.name = 'NotasError';
        this.estado = estado;
        this.codigo = codigo;
        this.campos = campos;
    }
}
/** Errores de dominio: type urn:demo:notas:<codigo>. */
export function errorNotas(estado, codigo, mensaje) {
    return new NotasError(estado, codigo, mensaje);
}
/** 400 de Bean Validation: campos en orden de declaracion, sin repetir. */
export function errorValidacion(campos) {
    return new NotasError(400, 'VALIDACION', 'La solicitud no cumple las validaciones.', [...new Set(campos)]);
}
/** 400 por cuerpo ilegible o parametro de ruta/query con tipo invalido. */
export function errorSolicitudInvalida() {
    return new NotasError(400, 'SOLICITUD_INVALIDA', 'La solicitud no se pudo leer o contiene un parametro invalido.');
}
/** 409 por carrera de unicidad o cualquier violacion de integridad (SQLSTATE clase 23). */
export function errorDuplicadoConcurrente() {
    return new NotasError(409, 'DUPLICADO_CONCURRENTE', 'El recurso ya existe: otro pedido lo creo a la vez.');
}
/** `instance` es el path de la solicitud (Spring lo completa con la URI sin query string). */
export function problemaDe(error, instance) {
    const generico = error.codigo === 'DUPLICADO_CONCURRENTE' || error.codigo === 'VALIDACION'
        || error.codigo === 'SOLICITUD_INVALIDA';
    const base = {
        detail: error.message,
        instance,
        status: error.estado,
        title: FRASES[error.estado] ?? 'Error',
        ...(generico ? {} : { type: `urn:demo:notas:${error.codigo.toLowerCase().replace(/_/g, '-')}` }),
        codigo: error.codigo,
    };
    return error.campos === undefined ? base : { ...base, campos: error.campos };
}
/** Problema generico 500 sin codigo de negocio (como el handler por defecto de Spring). */
export function problemaInterno(instance) {
    return {
        detail: 'An unexpected error occurred',
        instance,
        status: 500,
        title: FRASES[500] ?? 'Internal Server Error',
        codigo: 'INTERNAL_SERVER_ERROR',
    };
}
//# sourceMappingURL=errores.js.map