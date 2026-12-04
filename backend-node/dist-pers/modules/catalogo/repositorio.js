/** Adapta el TxClient de la plataforma (query devuelve unknown) a Consulta tipada. */
export function consultaDesde(tx) {
    return {
        query: async (text, values) => (await tx.query(text, values)),
    };
}
function sql(...fragmentos) {
    return fragmentos.join(' ');
}
const COLUMNAS_PERIODO = sql('id, codigo, anio, cuatrimestre,', "to_char(inicio_inscripcion, 'YYYY-MM-DD') AS inicio_inscripcion,", "to_char(fin_inscripcion, 'YYYY-MM-DD') AS fin_inscripcion,", "to_char(inicio_clases, 'YYYY-MM-DD') AS inicio_clases,", "to_char(fin_clases, 'YYYY-MM-DD') AS fin_clases,", "to_char(fin_examenes, 'YYYY-MM-DD') AS fin_examenes");
export async function existePeriodoPorCodigo(db, codigo) {
    const r = await db.query(sql('SELECT 1 AS x FROM catalogo_periodo_lectivo WHERE codigo = $1'), [codigo]);
    return r.rows.length > 0;
}
export async function insertarPeriodo(db, p) {
    const r = await db.query(sql('INSERT INTO catalogo_periodo_lectivo', '(codigo, anio, cuatrimestre, inicio_inscripcion, fin_inscripcion, inicio_clases, fin_clases, fin_examenes)', 'VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id'), [p.codigo, p.anio, p.cuatrimestre, p.inicioInscripcion, p.finInscripcion, p.inicioClases, p.finClases, p.finExamenes]);
    return Number(r.rows[0]?.id);
}
export async function listarPeriodos(db) {
    const r = await db.query(sql(`SELECT ${COLUMNAS_PERIODO}`, 'FROM catalogo_periodo_lectivo ORDER BY codigo ASC'));
    return r.rows;
}
export async function existePeriodoPorId(db, id) {
    const r = await db.query(sql('SELECT 1 AS x FROM catalogo_periodo_lectivo WHERE id = $1'), [id]);
    return r.rows.length > 0;
}
export async function cuatrimestreDePeriodo(db, id) {
    const r = await db.query(sql('SELECT cuatrimestre FROM catalogo_periodo_lectivo WHERE id = $1'), [id]);
    return r.rows[0]?.cuatrimestre;
}
export async function cuatrimestreDeMateria(db, id) {
    const r = await db.query(sql('SELECT cuatrimestre FROM catalogo_materia WHERE id = $1'), [id]);
    return r.rows[0]?.cuatrimestre;
}
export async function existeComisionPorCodigo(db, materiaId, periodoId, codigo) {
    const r = await db.query(sql('SELECT 1 AS x FROM catalogo_comision WHERE materia_id = $1 AND periodo_id = $2 AND codigo = $3'), [materiaId, periodoId, codigo]);
    return r.rows.length > 0;
}
export async function insertarComision(db, c) {
    // cupo_ocupado queda en su DEFAULT 0 y estado en 'ABIERTA', igual que el constructor Java.
    const r = await db.query(sql('INSERT INTO catalogo_comision', '(materia_id, periodo_id, codigo, turno, sede, dias, hora_inicio, hora_fin, docente_sintetico, cupo_total, estado)', "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'ABIERTA') RETURNING id"), [c.materiaId, c.periodoId, c.codigo, c.turno, c.sede, c.dias, c.horaInicio, c.horaFin, c.docenteSintetico, c.cupoTotal]);
    return Number(r.rows[0]?.id);
}
const COLUMNAS_COMISION = sql('id, materia_id, periodo_id, codigo, turno, sede, dias,', "to_char(hora_inicio, 'HH24:MI:SS') AS hora_inicio,", "to_char(hora_fin, 'HH24:MI:SS') AS hora_fin,", 'docente_sintetico, cupo_total, cupo_ocupado, estado');
export async function listarComisionesPorPeriodo(db, periodoId, materiaId) {
    if (materiaId === undefined) {
        const r = await db.query(sql(`SELECT ${COLUMNAS_COMISION}`, 'FROM catalogo_comision WHERE periodo_id = $1', 'ORDER BY materia_id ASC, codigo ASC'), [periodoId]);
        return r.rows;
    }
    const r = await db.query(sql(`SELECT ${COLUMNAS_COMISION}`, 'FROM catalogo_comision WHERE periodo_id = $1 AND materia_id = $2', 'ORDER BY codigo ASC'), [periodoId, materiaId]);
    return r.rows;
}
export async function obtenerComisionPorId(db, id) {
    const r = await db.query(sql(`SELECT ${COLUMNAS_COMISION}`, 'FROM catalogo_comision WHERE id = $1'), [id]);
    return r.rows[0];
}
/** UPDATE condicional: toma el bloqueo de fila; devuelve 1 solo si queda cupo y la comision esta abierta. */
export async function reservarCupoAtomico(db, id) {
    const r = await db.query(sql('UPDATE catalogo_comision SET cupo_ocupado = cupo_ocupado + 1', 'WHERE id = $1 AND estado = $2 AND cupo_ocupado < cupo_total'), [id, 'ABIERTA']);
    return r.rowCount ?? 0;
}
/** Liberacion atomica: nunca baja el contador por debajo de cero. */
export async function liberarCupoAtomico(db, id) {
    const r = await db.query(sql('UPDATE catalogo_comision SET cupo_ocupado = cupo_ocupado - 1 WHERE id = $1 AND cupo_ocupado > 0'), [id]);
    return r.rowCount ?? 0;
}
export async function comisionesDeDocente(db, usuario) {
    const r = await db.query(sql(`SELECT ${COLUMNAS_COMISION}`, 'FROM catalogo_comision WHERE docente_usuario = $1', 'ORDER BY periodo_id ASC, materia_id ASC, codigo ASC'), [usuario]);
    return r.rows;
}
/** Nombres de materias solo para los ids pedidos (Java cargaba todas; el resultado es el mismo). */
export async function nombresDeMaterias(db, ids) {
    const mapa = new Map();
    if (ids.length === 0)
        return mapa;
    const r = await db.query(sql('SELECT id, nombre FROM catalogo_materia WHERE id = ANY($1::bigint[])'), [ids]);
    for (const row of r.rows)
        mapa.set(Number(row.id), row.nombre);
    return mapa;
}
/** Ids de materias requeridas por una materia (correlatividades), en orden de id. */
export async function requeridasDe(db, materiaId) {
    const r = await db.query(sql('SELECT requiere_materia_id AS requiere FROM catalogo_correlatividad', 'WHERE materia_id = $1 ORDER BY id ASC'), [materiaId]);
    return r.rows.map((row) => Number(row.requiere));
}
//# sourceMappingURL=repositorio.js.map