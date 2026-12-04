function sql(...fragmentos) {
    return fragmentos.join(' ');
}
const COLUMNAS_CARRERA = sql('id, institucion_codigo, codigo, nombre, titulo_otorgado, duracion_anios, estado');
const COLUMNAS_PLAN = sql('id, carrera_id, codigo, descripcion,', "to_char(vigente_desde, 'YYYY-MM-DD') AS vigente_desde,", 'estado, carga_horaria_total');
const COLUMNAS_MATERIA = sql('id, plan_id, codigo, nombre, anio, cuatrimestre, tipo, carga_horaria');
const COLUMNAS_CORRELATIVIDAD = sql('c.id, c.materia_id, c.requiere_materia_id, c.tipo');
export async function carreraExisteCodigo(db, institucion, codigo) {
    const r = await db.query(sql('SELECT 1 AS x FROM catalogo_carrera WHERE institucion_codigo = $1 AND codigo = $2'), [institucion, codigo]);
    return r.rows.length > 0;
}
export async function insertarCarrera(db, c) {
    const r = await db.query(sql('INSERT INTO catalogo_carrera', '(institucion_codigo, codigo, nombre, titulo_otorgado, duracion_anios, estado, origen)', 'VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id'), [c.institucion, c.codigo, c.nombre, c.tituloOtorgado, c.duracionAnios, c.estado, c.origen]);
    return Number(r.rows[0]?.id);
}
export async function listarCarreras(db, institucion) {
    const r = await db.query(sql(`SELECT ${COLUMNAS_CARRERA}`, 'FROM catalogo_carrera WHERE institucion_codigo = $1 ORDER BY codigo ASC'), [institucion]);
    return r.rows;
}
export async function obtenerCarrera(db, id) {
    const r = await db.query(sql(`SELECT ${COLUMNAS_CARRERA}`, 'FROM catalogo_carrera WHERE id = $1'), [id]);
    return r.rows[0];
}
export async function planExisteCodigo(db, carreraId, codigo) {
    const r = await db.query(sql('SELECT 1 AS x FROM catalogo_plan_estudios WHERE carrera_id = $1 AND codigo = $2'), [carreraId, codigo]);
    return r.rows.length > 0;
}
export async function insertarPlan(db, p) {
    const r = await db.query(sql('INSERT INTO catalogo_plan_estudios', '(carrera_id, codigo, descripcion, vigente_desde, estado, carga_horaria_total)', 'VALUES ($1, $2, $3, $4, $5, $6) RETURNING id'), [p.carreraId, p.codigo, p.descripcion, p.vigenteDesde, p.estado, p.cargaHorariaTotal]);
    return Number(r.rows[0]?.id);
}
export async function listarPlanes(db, carreraId) {
    const r = await db.query(sql(`SELECT ${COLUMNAS_PLAN}`, 'FROM catalogo_plan_estudios WHERE carrera_id = $1 ORDER BY codigo ASC'), [carreraId]);
    return r.rows;
}
export async function obtenerPlan(db, id) {
    const r = await db.query(sql(`SELECT ${COLUMNAS_PLAN}`, 'FROM catalogo_plan_estudios WHERE id = $1'), [id]);
    return r.rows[0];
}
export async function materiaExisteCodigo(db, planId, codigo) {
    const r = await db.query(sql('SELECT 1 AS x FROM catalogo_materia WHERE plan_id = $1 AND codigo = $2'), [planId, codigo]);
    return r.rows.length > 0;
}
export async function insertarMateria(db, m) {
    const r = await db.query(sql('INSERT INTO catalogo_materia', '(plan_id, codigo, nombre, anio, cuatrimestre, tipo, carga_horaria)', 'VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id'), [m.planId, m.codigo, m.nombre, m.anio, m.cuatrimestre, m.tipo, m.cargaHoraria]);
    return Number(r.rows[0]?.id);
}
export async function listarMaterias(db, planId) {
    const r = await db.query(sql(`SELECT ${COLUMNAS_MATERIA}`, 'FROM catalogo_materia WHERE plan_id = $1 ORDER BY anio ASC, codigo ASC'), [planId]);
    return r.rows;
}
/** Materia solo si pertenece al plan indicado (findByIdAndPlanId). */
export async function obtenerMateriaDelPlan(db, id, planId) {
    const r = await db.query(sql(`SELECT ${COLUMNAS_MATERIA}`, 'FROM catalogo_materia WHERE id = $1 AND plan_id = $2'), [id, planId]);
    return r.rows[0];
}
export async function correlatividadExiste(db, materiaId, requiereId) {
    const r = await db.query(sql('SELECT 1 AS x FROM catalogo_correlatividad WHERE materia_id = $1 AND requiere_materia_id = $2'), [materiaId, requiereId]);
    return r.rows.length > 0;
}
export async function insertarCorrelatividad(db, materiaId, requiereId, tipo) {
    const r = await db.query(sql('INSERT INTO catalogo_correlatividad (materia_id, requiere_materia_id, tipo)', 'VALUES ($1, $2, $3) RETURNING id'), [materiaId, requiereId, tipo]);
    return Number(r.rows[0]?.id);
}
/** Aristas de todas las materias del plan (findByPlanId: join con materia, orden por id). */
export async function listarCorrelatividadesDelPlan(db, planId) {
    const r = await db.query(sql(`SELECT ${COLUMNAS_CORRELATIVIDAD}`, 'FROM catalogo_correlatividad c, catalogo_materia m', 'WHERE c.materia_id = m.id AND m.plan_id = $1 ORDER BY c.id'), [planId]);
    return r.rows;
}
//# sourceMappingURL=curricula-repositorio.js.map