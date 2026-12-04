/** Error de dominio compat: se traduce a { codigo, mensaje } con el status indicado. */
export class ErrorCompat extends Error {
    status;
    codigo;
    constructor(status, codigo, mensaje) {
        super(mensaje);
        this.name = 'ErrorCompat';
        this.status = status;
        this.codigo = codigo;
    }
}
export function noEncontrado(recurso) {
    return new ErrorCompat(404, 'COMPAT_NO_ENCONTRADO', `${recurso} no encontrado`);
}
/** 404 de recurso con el mensaje concreto del oraculo Java (COMPAT_RECURSO_NO_EXISTE). */
export function noExisteRecurso(mensaje) {
    return new ErrorCompat(404, 'COMPAT_RECURSO_NO_EXISTE', mensaje);
}
export function solicitudInvalida(detalle) {
    return new ErrorCompat(400, 'COMPAT_SOLICITUD_INVALIDA', detalle);
}
/** Cuerpo JSON como objeto plano; cualquier otra forma es solicitud invalida. */
export function cuerpoObjeto(cuerpo) {
    if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
        throw solicitudInvalida('Se esperaba un objeto JSON');
    }
    return cuerpo;
}
/** Filtra una lista por query params: texto con contains sin distinguir mayusculas, resto por igualdad. */
export function filtrar(filas, consulta, mapa) {
    let resultado = [...filas];
    for (const [param, campo] of Object.entries(mapa)) {
        const valor = consulta[param];
        if (valor === undefined || valor === '')
            continue;
        const buscado = valor.toLowerCase();
        resultado = resultado.filter((fila) => {
            const actual = leerCampo(fila, campo);
            if (actual === undefined || actual === null)
                return false;
            if (typeof actual === 'string')
                return actual.toLowerCase().includes(buscado);
            return String(actual) === valor;
        });
    }
    return resultado;
}
/** Lee un campo simple o anidado con punto, p. ej. "propuesta.nombre". */
export function leerCampo(fila, ruta) {
    let actual = fila;
    for (const parte of ruta.split('.')) {
        if (typeof actual !== 'object' || actual === null)
            return undefined;
        actual = actual[parte];
    }
    return actual;
}
/** Paginacion minima: limit/page si el cliente los envia. Semantica no verificada contra Java. */
export function paginar(filas, consulta) {
    const limite = Number(consulta['limit']);
    if (consulta['limit'] === undefined || !Number.isInteger(limite) || limite <= 0)
        return [...filas];
    const pagina = Math.max(1, Number(consulta['page'] ?? '1') || 1);
    return filas.slice((pagina - 1) * limite, pagina * limite);
}
export const OK = (cuerpo) => ({ status: 200, cuerpo });
export const CREADO = { status: 201 };
export const SIN_CONTENIDO = { status: 204 };
//# sourceMappingURL=tipos.js.map