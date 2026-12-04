/**
 * Errores del simulador (port de SimuladorNoEncontradoException, SimuladorManejadorErrores y los
 * errores de Spring que el controlador Java deja pasar).
 *
 * Dos formas, segun el origen en Java:
 *  - 'problem': ProblemDetail (application/problem+json) con title, status, detail e instance; sin type
 *    (Spring omite about:blank). Lo producen IllegalArgumentException, 404 de no encontrado, 409 e UUID invalido.
 *  - 'spring': cuerpo por defecto de Spring Boot (application/json) {timestamp, status, error, path}.
 *    Lo producen MethodArgumentNotValidException (@Valid) y cuerpo ilegible (HttpMessageNotReadable).
 */
export const CONTENT_TYPE_PROBLEM = 'application/problem+json';
export const CONTENT_TYPE_JSON = 'application/json';
const FRASES = {
    400: 'Bad Request',
    401: 'Unauthorized',
    404: 'Not Found',
    409: 'Conflict',
    500: 'Internal Server Error',
};
export class SimuladorError extends Error {
    estado;
    forma;
    /** Campos invalidos: solo para diagnostico interno; Spring no los expone en el cuerpo. */
    campos;
    constructor(estado, mensaje, forma = 'problem', campos) {
        super(mensaje);
        this.name = 'SimuladorError';
        this.estado = estado;
        this.forma = forma;
        this.campos = campos;
    }
}
/** Equivalente a SimuladorNoEncontradoException: 404 con el mismo texto que Java. */
export function noEncontrado(recurso, id) {
    return new SimuladorError(404, `${recurso} no encontrado: ${id}`);
}
/** Equivalente a IllegalArgumentException: 400 con el mensaje de la regla. */
export function reglaInvalida(mensaje) {
    return new SimuladorError(400, mensaje);
}
/** Equivalente a MethodArgumentNotValidException: cuerpo por defecto de Spring (sin campos). */
export function validacion(campos) {
    return new SimuladorError(400, 'La solicitud no cumple las validaciones.', 'spring', [...new Set(campos)]);
}
/** Cuerpo ilegible (HttpMessageNotReadableException): cuerpo por defecto de Spring. */
export function solicitudInvalida() {
    return new SimuladorError(400, 'La solicitud no se pudo leer o contiene un parametro invalido.', 'spring');
}
/** UUID de ruta invalido: MethodArgumentTypeMismatch con la causa de UUID.fromString como detail. */
export function uuidInvalido(valor) {
    return new SimuladorError(400, `Invalid UUID string: ${valor}`);
}
/** 409 por violacion de integridad (SQLSTATE clase 23), como DataIntegrityViolationException. */
export function conflicto() {
    return new SimuladorError(409, 'el registro entra en conflicto con uno existente o con una regla de integridad');
}
/** 401 sin sesion: la plataforma exige autenticacion en /api/demo/v1. */
export function noAutenticado() {
    return new SimuladorError(401, 'Se requiere sesion autenticada.');
}
export function problemaDe(error, instance) {
    const base = {
        title: FRASES[error.estado] ?? 'Error',
        status: error.estado,
        detail: error.message,
    };
    return instance === undefined ? base : { ...base, instance };
}
/** Cuerpo por defecto de Spring Boot (BasicErrorController). El timestamp lo pone el llamador. */
export function cuerpoSpringDefault(error, path, timestamp) {
    return { timestamp, status: error.estado, error: FRASES[error.estado] ?? 'Error', path };
}
/** 500 generico, sin detalle interno (como el handler por defecto de Spring). */
export function problemaInterno(instance) {
    const base = {
        title: FRASES[500] ?? 'Internal Server Error',
        status: 500,
        detail: 'An unexpected error occurred',
    };
    return instance === undefined ? base : { ...base, instance };
}
//# sourceMappingURL=errores.js.map