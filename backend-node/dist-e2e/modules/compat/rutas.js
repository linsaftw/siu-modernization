import { OPERACIONES_GUARANI } from './operaciones.js';
/**
 * Operaciones sin fuente publica para responder: 501 COMPAT_NO_IMPLEMENTADO (GAP explicito, no cuenta
 * como compatible). Vacia: los certificados v1 y v2 responden con la regla sintetica del oraculo Java
 * (ver handlers/certificados.ts), que no es la regla real de Guarani.
 */
export const RUTAS_GAP_501 = [];
/** Segmentos `{x}` aceptan cualquier valor no vacio sin barra. */
function coincide(plantilla, ruta) {
    const pa = plantilla.split('/');
    const ra = ruta.split('/');
    if (pa.length !== ra.length)
        return false;
    return pa.every((seg, i) => {
        const valor = ra[i] ?? '';
        return seg.startsWith('{') ? valor.length > 0 : seg === valor;
    });
}
export function resolverRuta(metodo, ruta) {
    const candidatas = OPERACIONES_GUARANI.filter((op) => coincide(op.ruta, ruta));
    if (candidatas.length === 0)
        return { tipo: 'ruta_inexistente' };
    const op = candidatas.find((c) => c.metodo === metodo.toUpperCase());
    if (op === undefined) {
        const allow = [...new Set(candidatas.map((c) => c.metodo))];
        return { tipo: 'metodo_no_permitido', allow };
    }
    return { tipo: 'operacion', op, gap: RUTAS_GAP_501.includes(op.ruta) };
}
/** Solo status e info son publicas (ADR 0015). */
export function esRutaPublica(metodo, ruta) {
    const r = resolverRuta(metodo, ruta);
    return r.tipo === 'operacion' && r.op.publica;
}
//# sourceMappingURL=rutas.js.map