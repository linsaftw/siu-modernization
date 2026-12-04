/**
 * ACL de memorias: 4 scopes (NATIONAL, INSTITUTION, COURSE, PRIVATE).
 * Regla: la autorizacion se evalua ANTES de recuperacion vectorial/SQL y ANTES de leer cache.
 * El cache se indexa por ACL epoch del tenant: revocar una membresia incrementa el epoch y vuelve invalidas las entradas.
 */
export const SCOPES = ['NATIONAL', 'INSTITUTION', 'COURSE', 'PRIVATE'];
export function esScope(valor) {
    return SCOPES.includes(valor);
}
/** Decide acceso. Sin membresia activa del mismo tenant => denegado. PRIVATE solo lo ve su OWNER. */
export async function autorizar(almacen, principal, scope, scopeId) {
    if (!esScope(scope))
        return { permitido: false, motivo: 'SCOPE_INVALIDO' };
    const m = await almacen.buscarMembresia(principal.tenantId, scope, scopeId, principal.memberId);
    if (!m)
        return { permitido: false, motivo: 'SIN_MEMBRESIA' };
    if (m.tenantId !== principal.tenantId)
        return { permitido: false, motivo: 'TENANT_CRUZADO' };
    if (m.revocada)
        return { permitido: false, motivo: 'MEMBRESIA_REVOCADA' };
    if (scope === 'PRIVATE' && m.rol !== 'OWNER')
        return { permitido: false, motivo: 'SIN_MEMBRESIA' };
    return { permitido: true, rol: m.rol };
}
/** Clave de cache: incluye tenant, scope, scopeId, epoch y consulta normalizada. Nunca es global entre tenants. */
export function claveCache(c) {
    return [c.tenantId, c.scope, c.scopeId, String(c.epoch), c.consulta.trim().toLowerCase().replace(/\s+/g, ' ')].join('|');
}
/** Revoca membresia y sube epoch del tenant: toda entrada de cache anterior deja de coincidir. */
export async function revocarMembresia(almacen, revocar, tenantId, scope, scopeId, memberId) {
    await revocar(tenantId, scope, scopeId, memberId);
    return almacen.incrementarEpoch(tenantId);
}
//# sourceMappingURL=alcance.js.map