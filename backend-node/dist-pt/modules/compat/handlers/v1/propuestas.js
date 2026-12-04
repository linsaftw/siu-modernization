import { crearPropuestasStore } from '../../store/propuestasStore.js';
import { ACTIVIDADES_PLAN, PLANES_VERSIONES, PROPUESTAS } from './datos.js';
import { cuerpoObjeto, filtrar, noEncontrado, OK, paginar, solicitudInvalida, } from './tipos.js';
const propuestas = crearPropuestasStore();
const FILTRO_PROPUESTAS = {
    propuesta_codigo: 'codigo',
    propuesta_nombre: 'nombre',
    ra_codigo: 'responsables_academicas.codigo',
    ra_nombre: 'responsables_academicas.nombre',
};
const FILTRO_PLANES = {
    propuesta_nombre: 'propuesta.nombre',
    propuesta_codigo: 'propuesta.codigo',
    plan_nombre: 'plan.nombre',
    plan_codigo: 'plan.codigo',
    version_nombre: 'nombre',
    version_codigo: 'codigo',
    titulo_araucano: 'titulo_araucano',
};
/** Siembra idempotente de propuestas sinteticas dentro de la transaccion del request. */
async function sembrar(tx, tenantId) {
    for (const p of PROPUESTAS) {
        await propuestas.sembrar(tx, tenantId, String(p['propuesta']), p);
    }
}
function aFila(p) {
    return p.datos;
}
/** GET /propuestas-formativas: lista desde compat_propuestas. */
export const listarPropuestas = async (ctx) => {
    const filas = await ctx.transaccion(async (tx) => {
        await sembrar(tx, ctx.tenantId);
        return propuestas.listar(tx, ctx.tenantId);
    });
    return OK(paginar(filtrar(filas.map(aFila), ctx.query, FILTRO_PROPUESTAS), ctx.query));
};
/** GET /propuestas-formativas/{id_propuesta}. */
export const obtenerPropuesta = async (ctx) => {
    const id = ctx.params['id_propuesta'] ?? '';
    if (!/^\d+$/.test(id))
        throw solicitudInvalida('id_propuesta debe ser entero');
    const encontrada = await ctx.transaccion(async (tx) => {
        await sembrar(tx, ctx.tenantId);
        return propuestas.obtener(tx, ctx.tenantId, id);
    });
    if (encontrada === undefined)
        throw noEncontrado('Propuesta');
    return OK(aFila(encontrada));
};
/** GET /planes-versiones: filtros por propuesta, plan y version (nombre/codigo). */
export const listarPlanesVersiones = async (ctx) => OK(paginar(filtrar(PLANES_VERSIONES, ctx.query, FILTRO_PLANES), ctx.query));
/** GET /planes-versiones/{id_plan_version}/actividades. */
export const actividadesPlanVersion = async (ctx) => {
    const id = ctx.params['id_plan_version'] ?? '';
    if (!PLANES_VERSIONES.some((v) => String(v['plan_version']) === id))
        throw noEncontrado('Plan version');
    return OK(ACTIVIDADES_PLAN[id] ?? []);
};
/**
 * POST /notificaciones-pagos: valida transaccion (entero) y estado (texto). Solo acepta la
 * notificacion; no hay store de pagos compat, por lo que no se persiste ni se concilia.
 */
export const notificacionesPagos = async (ctx) => {
    const cuerpo = cuerpoObjeto(ctx.cuerpo);
    if (typeof cuerpo['transaccion'] !== 'number' || !Number.isInteger(cuerpo['transaccion'])) {
        throw solicitudInvalida('transaccion debe ser entero');
    }
    if (typeof cuerpo['estado'] !== 'string')
        throw solicitudInvalida('estado debe ser texto');
    return { status: 201 };
};
/** POST /morosos: valida la lista de transacciones; no hay store de morosidad, no se persiste. */
export const morosos = async (ctx) => {
    const cuerpo = cuerpoObjeto(ctx.cuerpo);
    if (!Array.isArray(cuerpo['transacciones']))
        throw solicitudInvalida('transacciones debe ser lista');
    return { status: 201 };
};
//# sourceMappingURL=propuestas.js.map