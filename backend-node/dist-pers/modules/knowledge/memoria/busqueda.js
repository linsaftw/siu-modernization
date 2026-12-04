import { autorizar, claveCache } from '../acl/alcance.js';
/**
 * Orden fijo: 1) ACL, 2) lectura de cache con epoch, 3) recuperacion, 4) filtro de retractadas, 5) cache.
 * Nunca se consulta recuperacion ni cache para un scope no autorizado.
 */
export async function buscarConocimiento(deps, principal, scope, scopeId, consulta) {
    const dec = await autorizar(deps.acl, principal, scope, scopeId);
    if (!dec.permitido)
        return { ok: false, motivo: dec.motivo };
    const s = scope;
    const epoch = await deps.acl.epoch(principal.tenantId);
    const clave = claveCache({ tenantId: principal.tenantId, scope: s, scopeId, epoch, consulta });
    const enCache = deps.cache.get(clave);
    if (enCache)
        return { ok: true, fragmentos: enCache, desdeCache: true };
    const crudos = await deps.recuperacion.buscarFragmentos(principal.tenantId, s, scopeId, consulta);
    const fragmentos = crudos.filter((f) => !f.retractada && f.scope === s && f.scopeId === scopeId);
    deps.cache.set(clave, fragmentos);
    return { ok: true, fragmentos, desdeCache: false };
}
/** Cache en memoria con tope de entradas (LRU simple por orden de insercion). */
export function crearCache(maximo) {
    const mapa = new Map();
    return {
        get: (clave) => mapa.get(clave),
        set: (clave, valor) => {
            if (mapa.has(clave))
                mapa.delete(clave);
            mapa.set(clave, valor);
            if (mapa.size > maximo) {
                const primera = mapa.keys().next();
                if (!primera.done)
                    mapa.delete(primera.value);
            }
        },
    };
}
//# sourceMappingURL=busqueda.js.map