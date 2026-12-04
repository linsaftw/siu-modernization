import { toProblemDetail } from '../../../../platform/http/errors.js';
/** 501 explicito para operaciones sin fuente o sin semantica verificada. Nunca 2xx. */
export function noImplementado(op, motivo) {
    const cuerpo = toProblemDetail(501, 'COMPAT_NO_IMPLEMENTADO', `${op.metodo} ${op.ruta}: ${motivo}`);
    return { status: 501, body: cuerpo };
}
/** 404 de recurso inexistente dentro del tenant. */
export function noEncontrado(op, detalle) {
    const cuerpo = toProblemDetail(404, 'COMPAT_RECURSO_NO_ENCONTRADO', `${op.ruta}: ${detalle}`);
    return { status: 404, body: cuerpo };
}
/** Lee un id de path; undefined si falta o viene vacio (el router ya exige no vacio). */
export function parametro(params, nombre) {
    const valor = params[nombre];
    return valor === undefined || valor.length === 0 ? undefined : valor;
}
//# sourceMappingURL=compartido-v2.js.map