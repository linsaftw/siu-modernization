/**
 * Formato de error JSON de la plataforma Node, alineado con ErroresAcceso del backend Java:
 *   { "codigo": "<estable>", "mensaje": "<texto sin detalles internos>" }
 * y, cuando aplica, cabecera Retry-After. Sin stack traces ni valores de entrada.
 */
export class AppError extends Error {
    statusCode;
    codigo;
    retryAfterSeconds;
    constructor(statusCode, codigo, mensaje, options = {}) {
        super(mensaje);
        this.name = 'AppError';
        this.statusCode = statusCode;
        this.codigo = codigo;
        this.retryAfterSeconds = options.retryAfterSeconds;
    }
}
const FASTIFY_STATUS_CODES = {
    400: { codigo: 'SOLICITUD_INVALIDA', mensaje: 'Solicitud invalida' },
    401: { codigo: 'NO_AUTENTICADO', mensaje: 'Se requiere autenticacion' },
    403: { codigo: 'PROHIBIDO', mensaje: 'Operacion no permitida' },
    404: { codigo: 'NO_ENCONTRADO', mensaje: 'Recurso no encontrado' },
    405: { codigo: 'METODO_NO_PERMITIDO', mensaje: 'Metodo no permitido' },
    409: { codigo: 'CONFLICTO', mensaje: 'Conflicto con el estado actual' },
    413: { codigo: 'PAYLOAD_DEMASIADO_GRANDE', mensaje: 'Cuerpo de la solicitud demasiado grande' },
    415: { codigo: 'TIPO_NO_SOPORTADO', mensaje: 'Tipo de contenido no soportado' },
    429: { codigo: 'DEMASIADAS_SOLICITUDES', mensaje: 'Demasiadas solicitudes' },
};
const INTERNAL = { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' };
function statusOf(error) {
    if (typeof error === 'object' && error !== null && 'statusCode' in error) {
        const value = error.statusCode;
        return typeof value === 'number' ? value : undefined;
    }
    return undefined;
}
/** Traduce cualquier error (AppError, error de Fastify/validacion o desconocido) a respuesta HTTP. */
export function errorToResponse(error) {
    if (error instanceof AppError) {
        const headers = {};
        if (error.retryAfterSeconds !== undefined) {
            headers['retry-after'] = String(error.retryAfterSeconds);
        }
        return {
            statusCode: error.statusCode,
            body: { codigo: error.codigo, mensaje: error.message },
            headers,
        };
    }
    const status = statusOf(error);
    if (status !== undefined && status >= 400 && status < 500) {
        const known = FASTIFY_STATUS_CODES[status];
        return {
            statusCode: status,
            body: known ?? { codigo: 'SOLICITUD_INVALIDA', mensaje: 'Solicitud invalida' },
            headers: {},
        };
    }
    return { statusCode: 500, body: INTERNAL, headers: {} };
}
export function toProblemDetail(statusCode, title, detail) {
    return { type: 'about:blank', title, status: statusCode, detail };
}
//# sourceMappingURL=errors.js.map