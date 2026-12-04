function aCurso(fila) {
    return { id: fila.id, version: fila.version, datos: fila.datos };
}
export function crearCursosStore() {
    return {
        async listar(tx, tenantId) {
            const res = (await tx.query('SELECT id, version, datos FROM compat_cursos WHERE tenant_id = $1 ORDER BY id', [tenantId]));
            return res.rows.map(aCurso);
        },
        async obtener(tx, tenantId, id) {
            const res = (await tx.query('SELECT id, version, datos FROM compat_cursos WHERE tenant_id = $1 AND id = $2', [tenantId, id]));
            const fila = res.rows[0];
            return fila === undefined ? undefined : aCurso(fila);
        },
        async crear(tx, tenantId, id, datos) {
            const res = (await tx.query('INSERT INTO compat_cursos (tenant_id, id, version, datos) VALUES ($1, $2, 1, $3::jsonb) RETURNING id, version, datos', [tenantId, id, JSON.stringify(datos)]));
            const fila = res.rows[0];
            if (fila === undefined)
                throw new Error('INSERT compat_cursos sin fila devuelta');
            return aCurso(fila);
        },
        async actualizar(tx, tenantId, id, versionEsperada, datos) {
            const res = (await tx.query(`UPDATE compat_cursos SET datos = $4::jsonb, version = version + 1, updated_at = now()
          WHERE tenant_id = $1 AND id = $2 AND version = $3
          RETURNING id, version, datos`, [tenantId, id, versionEsperada, JSON.stringify(datos)]));
            const fila = res.rows[0];
            return fila === undefined ? undefined : aCurso(fila);
        },
        async borrar(tx, tenantId, id) {
            const res = (await tx.query('DELETE FROM compat_cursos WHERE tenant_id = $1 AND id = $2', [tenantId, id]));
            return (res.rowCount ?? 0) > 0;
        },
    };
}
//# sourceMappingURL=cursosStore.js.map