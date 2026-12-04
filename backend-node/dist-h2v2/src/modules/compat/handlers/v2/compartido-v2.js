const REASON_V2 = {
    400: 'Bad Request',
    403: 'Forbidden',
    404: 'Not Found',
    405: 'Method Not Allowed',
    409: 'Conflict',
    412: 'Precondition Failed',
    422: 'Unprocessable Entity',
    500: 'Internal Server Error',
    501: 'Not Implemented',
};
/** Detalle generico que el oraculo Java devuelve en todo 404 de recurso inexistente. */
export const DETALLE_404_V2 = 'El recurso no existe en la demo sintetica.';
export function problemaV2(status, codigo, detail, req) {
    return {
        detail,
        instance: req.ruta,
        status,
        title: REASON_V2[status] ?? 'Error',
        codigo,
    };
}
/** 501 explicito para operaciones sin fuente o sin semantica verificada. Nunca 2xx. */
export function noImplementado(op, motivo, req) {
    return {
        status: 501,
        body: problemaV2(501, 'COMPAT_NO_IMPLEMENTADO', `${op.metodo} ${op.ruta}: ${motivo}`, req),
    };
}
/** 404 de recurso inexistente dentro del tenant (mismo detalle generico que Java). */
export function noEncontrado(req) {
    return {
        status: 404,
        body: problemaV2(404, 'COMPAT_NO_ENCONTRADO', DETALLE_404_V2, req),
    };
}
/** Lee un id de path; undefined si falta o viene vacio (el router ya exige no vacio). */
export function parametro(params, nombre) {
    const valor = params[nombre];
    return valor === undefined || valor.length === 0 ? undefined : valor;
}
//# sourceMappingURL=compartido-v2.js.map