/**
 * Acceso SQL nativo a las tablas pago_* (port de PagosRepositorio.java). Parametros $n; todas las
 * escrituras reciben el mismo cliente de la transaccion del servicio (nunca pool.query dentro de tx).
 */
import type { EventoWebhook } from './evento.js';

export interface ResultadoSql {
  readonly rows: Record<string, unknown>[];
  readonly rowCount: number | null;
}

export interface Sql {
  query(texto: string, valores?: readonly unknown[]): Promise<ResultadoSql>;
}

export type EstadoOrden = 'PENDIENTE' | 'ACREDITADA' | 'RECHAZADA';

export interface OrdenPago {
  readonly id: string;
  readonly pagadorRef: string;
  readonly institucionCodigo: string;
  readonly concepto: string;
  /** NUMERIC(14,2) como texto decimal exacto. */
  readonly monto: string;
  readonly moneda: string;
  readonly estado: EstadoOrden;
  readonly referencia: string;
  readonly huellaSolicitud: string;
  readonly creadoEn: string;
  readonly actualizadoEn: string;
}

export interface NuevaOrden {
  readonly id: string;
  readonly pagadorRef: string;
  readonly institucionCodigo: string;
  readonly concepto: string;
  readonly monto: string;
  readonly moneda: string;
  readonly referencia: string;
  readonly idempotencyKey: string;
  readonly huellaSolicitud: string;
  readonly ahora: Date;
}

export interface TotalMoneda {
  readonly moneda: string;
  readonly asientos: number;
  /** Decimal exacto como texto (SUM de NUMERIC). */
  readonly debe: string;
  readonly haber: string;
}

export interface OperacionSandbox {
  readonly id: string;
  readonly referencia: string;
  readonly monto: string;
  readonly moneda: string;
  readonly estado: string;
}

export interface AsientoSandbox {
  readonly referencia: string;
  readonly monto: string;
}

const COLUMNAS_ORDEN = 'id, pagador_ref, institucion_codigo, concepto, monto, moneda, estado, referencia, '
  + 'huella_solicitud, creado_en, actualizado_en';

/** Formato ISO_INSTANT de Java: segundos sin fraccion cuando es exacto, si no milisegundos. */
export function instanteIso(valor: unknown): string {
  const fecha = valor instanceof Date ? valor : new Date(String(valor));
  return fecha.toISOString().replace('.000Z', 'Z');
}

function mapearOrden(r: Record<string, unknown>): OrdenPago {
  return {
    id: String(r['id']),
    pagadorRef: String(r['pagador_ref']),
    institucionCodigo: String(r['institucion_codigo']),
    concepto: String(r['concepto']),
    monto: String(r['monto']),
    moneda: String(r['moneda']).trim(),
    estado: String(r['estado']) as EstadoOrden,
    referencia: String(r['referencia']),
    huellaSolicitud: String(r['huella_solicitud']).trim(),
    creadoEn: instanteIso(r['creado_en']),
    actualizadoEn: instanteIso(r['actualizado_en']),
  };
}

/** Inserta la orden si no existe la pareja (pagador, idempotency_key). true si se inserto. */
export async function insertarOrden(sql: Sql, o: NuevaOrden): Promise<boolean> {
  const r = await sql.query(
    'INSERT INTO pago_orden (id, pagador_ref, institucion_codigo, concepto, monto, moneda, estado, '
    + 'referencia, idempotency_key, huella_solicitud, creado_en, actualizado_en) '
    + "VALUES ($1, $2, $3, $4, $5, $6, 'PENDIENTE', $7, $8, $9, $10, $10) ON CONFLICT DO NOTHING",
    [o.id, o.pagadorRef, o.institucionCodigo, o.concepto, o.monto, o.moneda, o.referencia,
      o.idempotencyKey, o.huellaSolicitud, o.ahora],
  );
  return r.rowCount === 1;
}

export async function buscarOrden(sql: Sql, id: string): Promise<OrdenPago | undefined> {
  const r = await sql.query(`SELECT ${COLUMNAS_ORDEN} FROM pago_orden WHERE id = $1`, [id]);
  return r.rows[0] === undefined ? undefined : mapearOrden(r.rows[0]);
}

export async function buscarPorIdempotencia(sql: Sql, pagadorRef: string, idempotencyKey: string)
: Promise<OrdenPago | undefined> {
  const r = await sql.query(
    `SELECT ${COLUMNAS_ORDEN} FROM pago_orden WHERE pagador_ref = $1 AND idempotency_key = $2`,
    [pagadorRef, idempotencyKey],
  );
  return r.rows[0] === undefined ? undefined : mapearOrden(r.rows[0]);
}

/** SELECT ... FOR UPDATE: serializa eventos sobre la misma orden. */
export async function bloquearPorReferencia(sql: Sql, referencia: string): Promise<OrdenPago | undefined> {
  const r = await sql.query(`SELECT ${COLUMNAS_ORDEN} FROM pago_orden WHERE referencia = $1 FOR UPDATE`, [referencia]);
  return r.rows[0] === undefined ? undefined : mapearOrden(r.rows[0]);
}

export async function cambiarEstado(sql: Sql, ordenId: string, nuevo: EstadoOrden, ahora: Date): Promise<void> {
  await sql.query('UPDATE pago_orden SET estado = $1, actualizado_en = $2 WHERE id = $3', [nuevo, ahora, ordenId]);
}

/** Registra el evento; false si el event_id ya existia (reenvio del proveedor). */
export async function insertarEvento(sql: Sql, e: EventoWebhook, payloadSha256: string, ahora: Date): Promise<boolean> {
  const r = await sql.query(
    'INSERT INTO pago_evento_proveedor (event_id, orden_id, tipo, referencia, monto, moneda, resultado, '
    + "payload_sha256, recibido_en) VALUES ($1, NULL, $2, $3, $4, $5, 'EN_PROCESO', $6, $7) "
    + 'ON CONFLICT (event_id) DO NOTHING',
    [e.eventId, e.tipo, e.referencia, e.monto, e.moneda, payloadSha256, ahora],
  );
  return r.rowCount === 1;
}

export async function resolverEvento(sql: Sql, eventId: string, ordenId: string | null, resultado: string)
: Promise<void> {
  await sql.query('UPDATE pago_evento_proveedor SET orden_id = $1, resultado = $2 WHERE event_id = $3',
    [ordenId, resultado, eventId]);
}

export async function insertarAsiento(sql: Sql, a: {
  readonly id: string;
  readonly ordenId: string;
  readonly eventId: string;
  readonly fecha: string;
  readonly moneda: string;
  readonly monto: string;
  readonly ahora: Date;
  readonly cuentaDebe: string;
  readonly cuentaHaber: string;
}): Promise<void> {
  await sql.query(
    'INSERT INTO pago_asiento (id, orden_id, evento_id, fecha, moneda, monto, creado_en) '
    + 'VALUES ($1, $2, $3, $4, $5, $6, $7)',
    [a.id, a.ordenId, a.eventId, a.fecha, a.moneda, a.monto, a.ahora],
  );
  await insertarLinea(sql, a.id, 1, a.cuentaDebe, a.monto, '0');
  await insertarLinea(sql, a.id, 2, a.cuentaHaber, '0', a.monto);
}

async function insertarLinea(sql: Sql, asientoId: string, numero: number, cuenta: string, debe: string, haber: string)
: Promise<void> {
  await sql.query(
    'INSERT INTO pago_asiento_linea (asiento_id, numero_linea, cuenta_codigo, debe, haber) '
    + 'VALUES ($1, $2, $3, $4, $5)',
    [asientoId, numero, cuenta, debe, haber],
  );
}

/** Instante de acreditacion (creado_en del asiento), en ISO_INSTANT. */
export async function fechaAcreditacion(sql: Sql, ordenId: string): Promise<string | undefined> {
  const r = await sql.query('SELECT creado_en FROM pago_asiento WHERE orden_id = $1', [ordenId]);
  return r.rows[0] === undefined ? undefined : instanteIso(r.rows[0]['creado_en']);
}

export async function sha256DocumentoGuardado(sql: Sql, ordenId: string): Promise<string | undefined> {
  const r = await sql.query('SELECT sha256 FROM pago_documento WHERE orden_id = $1', [ordenId]);
  return r.rows[0] === undefined ? undefined : String(r.rows[0]['sha256']);
}

export async function insertarDocumento(sql: Sql, ordenId: string, numero: string, sha256: string, ahora: Date)
: Promise<void> {
  await sql.query('INSERT INTO pago_documento (orden_id, numero, sha256, emitido_en) VALUES ($1, $2, $3, $4)',
    [ordenId, numero, sha256, ahora]);
}

/** Totales de partida doble por moneda de asientos con fecha en [desde, hasta]. */
export async function totalesPorMoneda(sql: Sql, desde: string, hasta: string): Promise<TotalMoneda[]> {
  const r = await sql.query(
    'SELECT a.moneda, COUNT(DISTINCT a.id) AS asientos, '
    + 'COALESCE(SUM(l.debe), 0) AS debe, COALESCE(SUM(l.haber), 0) AS haber '
    + 'FROM pago_asiento a JOIN pago_asiento_linea l ON l.asiento_id = a.id '
    + 'WHERE a.fecha BETWEEN $1 AND $2 GROUP BY a.moneda ORDER BY a.moneda',
    [desde, hasta],
  );
  return r.rows.map((x) => ({
    moneda: String(x['moneda']).trim(),
    asientos: Number(x['asientos']),
    debe: String(x['debe']),
    haber: String(x['haber']),
  }));
}

export async function asientosDesbalanceados(sql: Sql): Promise<number> {
  const r = await sql.query(
    'SELECT COUNT(*) AS n FROM (SELECT a.id FROM pago_asiento a '
    + 'JOIN pago_asiento_linea l ON l.asiento_id = a.id GROUP BY a.id '
    + 'HAVING SUM(l.debe) <> SUM(l.haber)) x',
  );
  return Number(r.rows[0]?.['n'] ?? 0);
}

export async function acreditadasSinAsiento(sql: Sql): Promise<number> {
  const r = await sql.query(
    "SELECT COUNT(*) AS n FROM pago_orden o WHERE o.estado = 'ACREDITADA' "
    + 'AND NOT EXISTS (SELECT 1 FROM pago_asiento a WHERE a.orden_id = o.id)',
  );
  return Number(r.rows[0]?.['n'] ?? 0);
}

/** Conteo por resultado, ordenado por resultado (LinkedHashMap de Java). */
export async function eventosPorResultado(sql: Sql): Promise<[string, number][]> {
  const r = await sql.query(
    'SELECT resultado, COUNT(*) AS n FROM pago_evento_proveedor GROUP BY resultado ORDER BY resultado',
  );
  return r.rows.map((x): [string, number] => [String(x['resultado']), Number(x['n'])]);
}

export async function codigoInstitucion(sql: Sql, institucionId: number): Promise<string | undefined> {
  const r = await sql.query('SELECT codigo FROM acc_institucion WHERE id = $1', [institucionId]);
  return r.rows[0] === undefined ? undefined : String(r.rows[0]['codigo']);
}

export async function listarOperaciones(sql: Sql, institucionCodigo: string): Promise<OperacionSandbox[]> {
  const r = await sql.query(
    'SELECT id, referencia, monto, moneda, estado FROM pago_orden '
    + 'WHERE institucion_codigo = $1 ORDER BY creado_en, referencia',
    [institucionCodigo],
  );
  return r.rows.map((x) => ({
    id: String(x['id']),
    referencia: String(x['referencia']),
    monto: String(x['monto']),
    moneda: String(x['moneda']).trim(),
    estado: String(x['estado']),
  }));
}

export async function listarAsientos(sql: Sql, institucionCodigo: string): Promise<AsientoSandbox[]> {
  const r = await sql.query(
    'SELECT o.referencia, a.monto FROM pago_asiento a '
    + 'JOIN pago_orden o ON o.id = a.orden_id '
    + 'WHERE o.institucion_codigo = $1 ORDER BY a.fecha, o.referencia',
    [institucionCodigo],
  );
  return r.rows.map((x) => ({ referencia: String(x['referencia']), monto: String(x['monto']) }));
}
