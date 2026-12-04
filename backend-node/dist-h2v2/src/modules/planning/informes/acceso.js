import { withTransaction } from '../../../platform/db/pool.js';
export async function consultarIndicador(consulta) {
    if (consulta.acl === undefined)
        return null;
    const permitido = await consulta.acl(consulta.tenantId, consulta.indicadorId);
    if (!permitido)
        return null;
    const clave = `indicador:${consulta.tenantId}:${consulta.indicadorId}`;
    const enCache = consulta.cache?.get(clave);
    if (enCache !== undefined) {
        return { indicadorId: consulta.indicadorId, tenantId: consulta.tenantId, datos: enCache };
    }
    const datos = await consulta.retrieval(clave);
    consulta.cache?.set(clave, datos);
    return { indicadorId: consulta.indicadorId, tenantId: consulta.tenantId, datos };
}
/** ACL respaldada en b_definition: el indicador debe pertenecer al tenant consultado. */
export function aclIndicadorPg(pool) {
    return (tenantId, indicadorId) => withTransaction(pool, async (tx) => {
        const r = (await tx.query('select 1 as ok from b_definition where tenant_id = $1 and id = $2', [tenantId, indicadorId]));
        return (r.rows?.length ?? 0) > 0;
    });
}
//# sourceMappingURL=acceso.js.map