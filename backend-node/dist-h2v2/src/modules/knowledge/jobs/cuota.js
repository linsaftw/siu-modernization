/** Cuotas por tenant y dia, y leases de jobs con reintentos acotados y cancelacion. */
/** Consume una llamada y sus tokens solo si entran en el limite; si no, no altera el uso. */
export function consumirCuota(uso, limites, tokens) {
    if (tokens < 0 || !Number.isInteger(tokens))
        throw new RangeError('tokens debe ser entero >= 0');
    if (uso.llamadas + 1 > limites.llamadasDia)
        return { ok: false, motivo: 'CUOTA_LLAMADAS' };
    if (uso.tokens + tokens > limites.tokensDia)
        return { ok: false, motivo: 'CUOTA_TOKENS' };
    uso.llamadas += 1;
    uso.tokens += tokens;
    return { ok: true };
}
export const MAX_INTENTOS = 3;
/** Toma un lease si esta en cola o si el lease anterior vencio. Respeta intentos maximos. */
export function tomarLease(job, dueno, ahora, ttlMs) {
    if (job.estado === 'CANCELLED' || job.estado === 'DONE')
        return { ok: false, motivo: 'TERMINAL' };
    if (job.estado === 'LEASED' && job.arrendamientoHasta !== null && job.arrendamientoHasta > ahora) {
        return { ok: false, motivo: 'LEASE_VIGENTE' };
    }
    if (job.intentos >= MAX_INTENTOS) {
        job.estado = 'FAILED';
        return { ok: false, motivo: 'INTENTOS_AGOTADOS' };
    }
    job.estado = 'LEASED';
    job.dueno = dueno;
    job.intentos += 1;
    job.arrendamientoHasta = ahora + ttlMs;
    return { ok: true };
}
/** Cancelar es terminal; un job ya cancelado no vuelve a QUEUED. */
export function cancelarJob(job) {
    if (job.estado === 'DONE' || job.estado === 'FAILED')
        return;
    job.estado = 'CANCELLED';
    job.dueno = null;
    job.arrendamientoHasta = null;
}
//# sourceMappingURL=cuota.js.map