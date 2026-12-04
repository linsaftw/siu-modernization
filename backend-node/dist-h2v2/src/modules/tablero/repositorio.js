async function filas(db, text, valores) {
    const resultado = await db.query(text, valores);
    return resultado.rows;
}
export async function codigoInstitucion(db, institucionId) {
    const rows = await filas(db, 'SELECT codigo FROM acc_institucion WHERE id = $1', [
        institucionId,
    ]);
    return rows[0]?.codigo ?? null;
}
/** periodo null = sin filtro de periodo (solo para retencion, cuyo universo es toda la institucion). */
function condicionPeriodo(periodo, valores) {
    if (periodo === null) {
        return '';
    }
    valores.push(periodo);
    return ` AND periodo = $${valores.length}`;
}
export async function filasOferta(db, institucion, periodo) {
    const valores = [institucion];
    const sql = `SELECT carrera, materia, comision, turno, cupo, inscriptos,
                      docentes_requeridos, docentes_asignados
               FROM tab_oferta_comision
               WHERE institucion = $1${condicionPeriodo(periodo, valores)}
               ORDER BY carrera, materia, comision`;
    return filas(db, sql, valores);
}
export async function filasRetencion(db, institucion, periodo) {
    const valores = [institucion];
    const sql = `SELECT carrera, cohorte, periodo, ingresantes, retenidos
               FROM tab_retencion
               WHERE institucion = $1${condicionPeriodo(periodo, valores)}
               ORDER BY carrera, cohorte, periodo`;
    return filas(db, sql, valores);
}
export async function filasDedicacion(db, institucion, periodo) {
    return filas(db, `SELECT dedicacion, cargos, horas_contratadas, horas_reportadas
     FROM tab_dedicacion
     WHERE institucion = $1 AND periodo = $2
     ORDER BY dedicacion`, [institucion, periodo]);
}
//# sourceMappingURL=repositorio.js.map