async function filas(db, texto, valores) {
    const resultado = (await db.query(texto, valores));
    return resultado.rows;
}
export async function buscarActivoPorUsuario(db, usuario) {
    // Espacios antes de WHERE y FROM: el SQL se arma con concatenacion de lineas (ver lecciones del repo).
    const rows = await filas(db, 'SELECT u.id, u.institucion_id, u.usuario, u.rol, u.clave_hash, i.codigo AS institucion_codigo ' +
        'FROM acc_usuario u JOIN acc_institucion i ON i.id = u.institucion_id ' +
        'WHERE u.usuario = $1 AND u.activo', [usuario]);
    const fila = rows[0];
    if (fila === undefined) {
        return undefined;
    }
    return {
        id: Number(fila['id']),
        institucionId: Number(fila['institucion_id']),
        usuario: String(fila['usuario']),
        rol: String(fila['rol']),
        claveHash: String(fila['clave_hash']),
        institucionCodigo: String(fila['institucion_codigo']),
    };
}
function aResumen(fila) {
    return {
        id: Number(fila['id']),
        usuario: String(fila['usuario']),
        nombreVisible: String(fila['nombre_visible']),
        rol: String(fila['rol']),
    };
}
export async function listarEnInstitucion(db, institucionId) {
    const rows = await filas(db, 'SELECT id, usuario, nombre_visible, rol FROM acc_usuario ' +
        'WHERE institucion_id = $1 AND activo ' +
        'ORDER BY usuario', [institucionId]);
    return rows.map((r) => aResumen(r));
}
export async function buscarEnInstitucion(db, id, institucionId) {
    const rows = await filas(db, 'SELECT id, usuario, nombre_visible, rol FROM acc_usuario ' +
        'WHERE id = $1 AND institucion_id = $2 AND activo', [id, institucionId]);
    const fila = rows[0];
    return fila === undefined ? undefined : aResumen(fila);
}
export async function contarPorRol(db, institucionId) {
    const rows = await filas(db, 'SELECT rol, count(*) AS total FROM acc_usuario ' +
        'WHERE institucion_id = $1 AND activo ' +
        'GROUP BY rol ORDER BY rol', [institucionId]);
    const resumen = {};
    for (const r of rows) {
        const fila = r;
        resumen[String(fila['rol'])] = Number(fila['total']);
    }
    return resumen;
}
/** Auditoria de solo insercion (acc_auditoria). Los triggers del esquema impiden UPDATE y DELETE. */
export async function auditar(db, institucionId, usuarioId, evento, resultado) {
    await db.query('INSERT INTO acc_auditoria (institucion_id, usuario_id, evento, resultado) VALUES ($1, $2, $3, $4)', [institucionId, usuarioId, evento, resultado]);
}
//# sourceMappingURL=repositorio.js.map