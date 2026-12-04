export function crearPropuestasStore() {
    return {
        async listar(tx, tenantId) {
            const res = (await tx.query('SELECT id, datos FROM compat_propuestas WHERE tenant_id = $1 ORDER BY id', [tenantId]));
            return res.rows.map((f) => ({ id: f.id, datos: f.datos }));
        },
        async obtener(tx, tenantId, id) {
            const res = (await tx.query('SELECT id, datos FROM compat_propuestas WHERE tenant_id = $1 AND id = $2', [tenantId, id]));
            const fila = res.rows[0];
            return fila === undefined ? undefined : { id: fila.id, datos: fila.datos };
        },
        async sembrar(tx, tenantId, id, datos) {
            const res = (await tx.query(`INSERT INTO compat_propuestas (tenant_id, id, datos) VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (tenant_id, id) DO NOTHING`, [tenantId, id, JSON.stringify(datos)]));
            return (res.rowCount ?? 0) > 0;
        },
    };
}
//# sourceMappingURL=propuestasStore.js.map