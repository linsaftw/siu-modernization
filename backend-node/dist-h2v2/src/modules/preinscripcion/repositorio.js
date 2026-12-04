export const ESTADO_BORRADOR = 'BORRADOR';
export const ESTADO_ENVIADA = 'ENVIADA';
const instante = (columna) => `to_char(${columna} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS ${columna}`;
const SELECCION = `
  SELECT id, titular, periodo_codigo, programa_codigo, estado, paso_actual, datos, version,
         ${instante('creado_en')}, ${instante('actualizado_en')}, ${instante('enviado_en')},
         confirmacion_codigo, verificacion_sha256
    FROM preinscripcion_borrador`;
function consultar(tx) {
    return async (texto, valores) => (await tx.query(texto, valores));
}
function mapear(fila) {
    return {
        id: fila.id,
        titular: fila.titular,
        periodo: fila.periodo_codigo,
        programa: fila.programa_codigo,
        estado: fila.estado,
        pasoActual: Number(fila.paso_actual),
        datos: fila.datos,
        version: Number(fila.version),
        creadoEn: fila.creado_en,
        actualizadoEn: fila.actualizado_en,
        enviadoEn: fila.enviado_en,
        codigo: fila.confirmacion_codigo,
        huella: fila.verificacion_sha256,
    };
}
/** Busca por id dentro de los borradores del titular. Con bloquear, toma FOR UPDATE. */
export async function buscar(tx, titular, id, bloquear) {
    const q = consultar(tx);
    const r = await q(`${SELECCION} WHERE id = $1 AND titular = $2${bloquear ? ' FOR UPDATE' : ''}`, [id, titular]);
    const fila = r.rows[0];
    return fila === undefined ? undefined : mapear(fila);
}
export async function buscarBorradorActivo(tx, titular, periodo, programa) {
    const r = await consultar(tx)(`${SELECCION} WHERE titular = $1 AND periodo_codigo = $2 AND programa_codigo = $3 AND estado = 'BORRADOR'`, [titular, periodo, programa]);
    const fila = r.rows[0];
    return fila === undefined ? undefined : mapear(fila);
}
export async function existeEnviada(tx, titular, periodo, programa) {
    const r = await consultar(tx)(`SELECT count(*) AS cantidad FROM preinscripcion_borrador
      WHERE titular = $1 AND periodo_codigo = $2 AND programa_codigo = $3 AND estado = 'ENVIADA'`, [titular, periodo, programa]);
    return Number(r.rows[0]?.cantidad ?? 0) > 0;
}
/**
 * Inserta un borrador nuevo. Devuelve 0 filas si ya habia un borrador activo para la combinacion
 * (indice parcial unico, ON CONFLICT DO NOTHING): el servicio devuelve ese borrador.
 */
export async function insertarBorrador(tx, id, titular, periodo, programa, ahora) {
    const r = await consultar(tx)(`INSERT INTO preinscripcion_borrador
       (id, titular, periodo_codigo, programa_codigo, estado, paso_actual, datos, version, creado_en, actualizado_en)
     VALUES ($1, $2, $3, $4, 'BORRADOR', 1, CAST('{}' AS jsonb), 0, $5, $5)
     ON CONFLICT (titular, periodo_codigo, programa_codigo) WHERE estado = 'BORRADOR'
     DO NOTHING`, [id, titular, periodo, programa, ahora]);
    return r.rowCount ?? 0;
}
/** Fusiona los cambios de un paso en datos (sin borrar campos de otros pasos) y sube la version. */
export async function actualizarPaso(tx, id, cambios, paso, ahora) {
    const r = await consultar(tx)(`UPDATE preinscripcion_borrador
        SET datos = datos || CAST($1 AS jsonb),
            paso_actual = $2,
            version = version + 1,
            actualizado_en = $3
      WHERE id = $4 AND estado = 'BORRADOR'`, [JSON.stringify(cambios), paso, ahora, id]);
    if ((r.rowCount ?? 0) !== 1) {
        throw new BorradorNoEditable();
    }
}
export async function marcarEnviada(tx, id, ahora, codigo, huella) {
    const r = await consultar(tx)(`UPDATE preinscripcion_borrador
        SET estado = 'ENVIADA',
            enviado_en = $1,
            confirmacion_codigo = $2,
            verificacion_sha256 = $3,
            version = version + 1,
            actualizado_en = $1
      WHERE id = $4 AND estado = 'BORRADOR'`, [ahora, codigo, huella, id]);
    if ((r.rowCount ?? 0) !== 1) {
        throw new BorradorNoEditable();
    }
}
export async function listar(tx, titular) {
    const r = await consultar(tx)(`${SELECCION} WHERE titular = $1 ORDER BY actualizado_en DESC, id`, [titular]);
    return r.rows.map(mapear);
}
/** Lo lanza el repositorio cuando el UPDATE no alcanza una fila en estado BORRADOR (Java: Conflicto). */
export class BorradorNoEditable extends Error {
    constructor() {
        super('El borrador ya no admite cambios.');
        this.name = 'BorradorNoEditable';
    }
}
//# sourceMappingURL=repositorio.js.map