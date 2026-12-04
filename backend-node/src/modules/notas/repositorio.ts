/**
 * Acceso SQL del modulo notas (port de NotasRepositorios.java y de las consultas JPA/JdbcClient
 * de NotasService). SQL explicito con parametros $n; todas las consultas filtran por tenant
 * (institucion_id) y se ejecutan con el mismo client de la transaccion.
 *
 * Instantes: se leen como texto UTC con microsegundos y se formatean como Instant.toString()
 * de Java (fraccion en grupos de 3 digitos). NUMERIC viaja como texto y se convierte con Decimal.
 */
import { Decimal } from './decimal.js';

/** Subconjunto de pg.PoolClient que usa el modulo. */
export interface Db {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[]; rowCount: number | null }>;
}

export type EstadoActa = 'ABIERTA' | 'CERRADA';
export type TipoEvento =
  | 'ACTA_CREADA' | 'NOTA_CARGADA' | 'NOTA_MODIFICADA' | 'ACTA_CERRADA' | 'ACTA_REABIERTA'
  | 'CORRECCION_AUDITADA';

export interface EscalaDom {
  readonly id: string;
  readonly institucionId: string;
  readonly nombre: string;
  readonly minimo: Decimal;
  readonly maximo: Decimal;
  readonly decimales: number;
  readonly notaAprobacion: Decimal;
  readonly creadaEn: string;
}

export interface ActaDom {
  readonly id: string;
  readonly institucionId: string;
  readonly comisionId: string;
  readonly periodo: string;
  readonly escalaId: string;
  readonly estado: EstadoActa;
  readonly creadaEn: string;
  readonly creadaPor: string;
  readonly cerradaEn: string | null;
  readonly cerradaPor: string | null;
}

export interface CalificacionDom {
  readonly id: string;
  readonly actaId: string;
  readonly institucionId: string;
  readonly inscripcionId: string;
  readonly valor: Decimal | null;
  readonly ausente: boolean;
  readonly actualizadaEn: string;
  readonly actualizadaPor: string;
}

export interface HistorialDom {
  readonly id: number;
  readonly inscripcionId: string | null;
  readonly tipo: TipoEvento;
  readonly antes: string | null;
  readonly despues: string | null;
  readonly motivo: string | null;
  readonly actor: string;
  readonly ocurridoEn: string;
}

/**
 * Expresion SQL: instante -> texto UTC con 6 decimales ("...SS.ffffffZ"); NULL propaga.
 * Las columnas llevan el nombre de Java; el formato final lo hace instanteIso().
 */
const ISO_UTC = (columna: string): string =>
  `to_char((${columna}) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Igual que Instant.toString() de Java: 0, 3 o 6 digitos de fraccion segun haga falta. */
export function instanteIso(texto: string | null): string | null {
  if (texto === null) {
    return null;
  }
  const m = /^(.*)\.(\d{6})Z$/.exec(texto);
  if (m === null) {
    return texto;
  }
  const frac = m[2] ?? '000000';
  if (frac === '000000') {
    return `${m[1] ?? ''}Z`;
  }
  if (frac.endsWith('000')) {
    return `${m[1] ?? ''}.${frac.slice(0, 3)}Z`;
  }
  return `${m[1] ?? ''}.${frac}Z`;
}

const SELECT_ESCALA = `
SELECT id, institucion_id, nombre, minimo::text AS minimo, maximo::text AS maximo, decimales,
       nota_aprobacion::text AS nota_aprobacion, ${ISO_UTC('creada_en')} AS creada_en
FROM notas_escala`;

const SELECT_ACTA = `
SELECT id, institucion_id, comision_id, periodo, escala_id, estado,
       ${ISO_UTC('creada_en')} AS creada_en, creada_por,
       ${ISO_UTC('cerrada_en')} AS cerrada_en, cerrada_por
FROM notas_acta`;

const SELECT_CALIFICACION = `
SELECT id, acta_id, institucion_id, inscripcion_id, valor::text AS valor, ausente,
       ${ISO_UTC('actualizada_en')} AS actualizada_en, actualizada_por
FROM notas_calificacion`;

const SELECT_HISTORIAL = `
SELECT id, inscripcion_id, tipo, antes, despues, motivo, actor,
       ${ISO_UTC('ocurrido_en')} AS ocurrido_en
FROM notas_historial`;

type Fila = Record<string, unknown>;

async function filas(db: Db, sql: string, valores: readonly unknown[]): Promise<Fila[]> {
  const r = await db.query(sql, valores);
  return r.rows as Fila[];
}

function aEscala(f: Fila): EscalaDom {
  return {
    id: String(f['id']),
    institucionId: String(f['institucion_id']),
    nombre: String(f['nombre']),
    minimo: Decimal.parse(String(f['minimo'])),
    maximo: Decimal.parse(String(f['maximo'])),
    decimales: Number(f['decimales']),
    notaAprobacion: Decimal.parse(String(f['nota_aprobacion'])),
    creadaEn: instanteIso(String(f['creada_en'])) ?? '',
  };
}

function aActa(f: Fila): ActaDom {
  return {
    id: String(f['id']),
    institucionId: String(f['institucion_id']),
    comisionId: String(f['comision_id']),
    periodo: String(f['periodo']),
    escalaId: String(f['escala_id']),
    estado: String(f['estado']) === 'CERRADA' ? 'CERRADA' : 'ABIERTA',
    creadaEn: instanteIso(String(f['creada_en'])) ?? '',
    creadaPor: String(f['creada_por']),
    cerradaEn: instanteIso(f['cerrada_en'] === null ? null : String(f['cerrada_en'])),
    cerradaPor: f['cerrada_por'] === null ? null : String(f['cerrada_por']),
  };
}

function aCalificacion(f: Fila): CalificacionDom {
  return {
    id: String(f['id']),
    actaId: String(f['acta_id']),
    institucionId: String(f['institucion_id']),
    inscripcionId: String(f['inscripcion_id']),
    valor: f['valor'] === null ? null : Decimal.parse(String(f['valor'])),
    ausente: f['ausente'] === true,
    actualizadaEn: instanteIso(String(f['actualizada_en'])) ?? '',
    actualizadaPor: String(f['actualizada_por']),
  };
}

function aHistorial(f: Fila): HistorialDom {
  return {
    id: Number(f['id']),
    inscripcionId: f['inscripcion_id'] === null ? null : String(f['inscripcion_id']),
    tipo: String(f['tipo']) as TipoEvento,
    antes: f['antes'] === null ? null : String(f['antes']),
    despues: f['despues'] === null ? null : String(f['despues']),
    motivo: f['motivo'] === null ? null : String(f['motivo']),
    actor: String(f['actor']),
    ocurridoEn: instanteIso(String(f['ocurrido_en'])) ?? '',
  };
}

// ---- escalas ----

export async function escalaPorId(db: Db, inst: string, id: string): Promise<EscalaDom | undefined> {
  const f = await filas(db, `${SELECT_ESCALA} WHERE id = $1 AND institucion_id = $2`, [id, inst]);
  return f[0] === undefined ? undefined : aEscala(f[0]);
}

export async function escalasDeInstitucion(db: Db, inst: string): Promise<EscalaDom[]> {
  const f = await filas(db, `${SELECT_ESCALA} WHERE institucion_id = $1 ORDER BY nombre ASC`, [inst]);
  return f.map(aEscala);
}

export async function existeEscalaNombre(db: Db, inst: string, nombre: string): Promise<boolean> {
  const f = await filas(db,
    'SELECT 1 AS existe FROM notas_escala WHERE institucion_id = $1 AND nombre = $2 LIMIT 1',
    [inst, nombre]);
  return f.length > 0;
}

export async function insertarEscala(db: Db, e: EscalaDom): Promise<void> {
  await db.query(`
INSERT INTO notas_escala (id, institucion_id, nombre, minimo, maximo, decimales, nota_aprobacion, creada_en)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz)`,
  [e.id, e.institucionId, e.nombre, e.minimo.toPlainString(), e.maximo.toPlainString(), e.decimales,
    e.notaAprobacion.toPlainString(), e.creadaEn]);
}

// ---- actas ----

export async function existeActa(db: Db, inst: string, comision: string, periodo: string): Promise<boolean> {
  const f = await filas(db,
    'SELECT 1 AS existe FROM notas_acta WHERE institucion_id = $1 AND comision_id = $2 AND periodo = $3 LIMIT 1',
    [inst, comision, periodo]);
  return f.length > 0;
}

export async function actaPorId(db: Db, inst: string, id: string): Promise<ActaDom | undefined> {
  const f = await filas(db, `${SELECT_ACTA} WHERE id = $1 AND institucion_id = $2`, [id, inst]);
  return f[0] === undefined ? undefined : aActa(f[0]);
}

/** Bloqueo pesimista de fila (FOR UPDATE): serializa cargas, cierres y correcciones de la acta. */
export async function bloquearActa(db: Db, inst: string, id: string): Promise<ActaDom | undefined> {
  const f = await filas(db, `${SELECT_ACTA} WHERE id = $1 AND institucion_id = $2 FOR UPDATE`, [id, inst]);
  return f[0] === undefined ? undefined : aActa(f[0]);
}

/** Acta mas reciente de una comision (la vista por comision toma la primera). */
export async function actaMasRecienteDeComision(
  db: Db,
  inst: string,
  comision: string,
  periodo: string | null,
): Promise<ActaDom | undefined> {
  const f = periodo === null
    ? await filas(db,
      `${SELECT_ACTA} WHERE institucion_id = $1 AND comision_id = $2 ORDER BY creada_en DESC LIMIT 1`,
      [inst, comision])
    : await filas(db,
      `${SELECT_ACTA} WHERE institucion_id = $1 AND comision_id = $2 AND periodo = $3
       ORDER BY creada_en DESC LIMIT 1`,
      [inst, comision, periodo]);
  return f[0] === undefined ? undefined : aActa(f[0]);
}

export async function insertarActa(db: Db, a: ActaDom): Promise<void> {
  await db.query(`
INSERT INTO notas_acta (id, institucion_id, comision_id, periodo, escala_id, estado, creada_en, creada_por,
                        cerrada_en, cerrada_por)
VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz, $8, NULL, NULL)`,
  [a.id, a.institucionId, a.comisionId, a.periodo, a.escalaId, a.estado, a.creadaEn, a.creadaPor]);
}

/** Persiste estado y cierre (cerrar o reabrir). */
export async function actualizarEstadoActa(db: Db, a: ActaDom): Promise<void> {
  await db.query(`
UPDATE notas_acta SET estado = $3, cerrada_en = $4::timestamptz, cerrada_por = $5
WHERE id = $1 AND institucion_id = $2`,
  [a.id, a.institucionId, a.estado, a.cerradaEn, a.cerradaPor]);
}

// ---- calificaciones ----

export async function calificacionesDeActa(db: Db, inst: string, actaId: string): Promise<CalificacionDom[]> {
  const f = await filas(db,
    `${SELECT_CALIFICACION} WHERE acta_id = $1 AND institucion_id = $2 ORDER BY inscripcion_id ASC`,
    [actaId, inst]);
  return f.map(aCalificacion);
}

export async function calificacionEnActa(
  db: Db,
  inst: string,
  actaId: string,
  inscripcionId: string,
): Promise<CalificacionDom | undefined> {
  const f = await filas(db,
    `${SELECT_CALIFICACION} WHERE acta_id = $1 AND institucion_id = $2 AND inscripcion_id = $3`,
    [actaId, inst, inscripcionId]);
  return f[0] === undefined ? undefined : aCalificacion(f[0]);
}

export async function insertarCalificacion(db: Db, c: CalificacionDom): Promise<void> {
  await db.query(`
INSERT INTO notas_calificacion (id, acta_id, institucion_id, inscripcion_id, valor, ausente,
                                actualizada_en, actualizada_por)
VALUES ($1, $2, $3, $4, NULL, FALSE, $5::timestamptz, $6)`,
  [c.id, c.actaId, c.institucionId, c.inscripcionId, c.actualizadaEn, c.actualizadaPor]);
}

export async function actualizarCalificacion(db: Db, c: CalificacionDom): Promise<void> {
  await db.query(`
UPDATE notas_calificacion SET valor = $3, ausente = $4, actualizada_en = $5::timestamptz, actualizada_por = $6
WHERE id = $1 AND institucion_id = $2`,
  [c.id, c.institucionId, c.valor === null ? null : c.valor.toPlainString(), c.ausente, c.actualizadaEn,
    c.actualizadaPor]);
}

/** Calificaciones sin valor y no marcadas como ausente (pendientes). */
export async function contarPendientes(db: Db, inst: string, actaId: string): Promise<number> {
  const f = await filas(db,
    `SELECT COUNT(*)::text AS n FROM notas_calificacion
     WHERE acta_id = $1 AND institucion_id = $2 AND valor IS NULL AND ausente = FALSE`,
    [actaId, inst]);
  return Number(f[0]?.['n'] ?? 0);
}

// ---- historial (append-only en la base, V500) ----

export async function insertarHistorial(
  db: Db,
  h: {
    readonly institucionId: string;
    readonly actaId: string;
    readonly inscripcionId: string | null;
    readonly tipo: TipoEvento;
    readonly antes: string | null;
    readonly despues: string | null;
    readonly motivo: string | null;
    readonly actor: string;
    readonly ocurridoEn: string;
  },
): Promise<void> {
  await db.query(`
INSERT INTO notas_historial (institucion_id, acta_id, inscripcion_id, tipo, antes, despues, motivo, actor,
                             ocurrido_en)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz)`,
  [h.institucionId, h.actaId, h.inscripcionId, h.tipo, h.antes, h.despues, h.motivo, h.actor, h.ocurridoEn]);
}

export async function historialDeActa(db: Db, inst: string, actaId: string): Promise<HistorialDom[]> {
  const f = await filas(db,
    `${SELECT_HISTORIAL} WHERE acta_id = $1 AND institucion_id = $2 ORDER BY ocurrido_en ASC, id ASC`,
    [actaId, inst]);
  return f.map(aHistorial);
}

// ---- vista por comision (acceso docente y seudonimos) ----

/** true si el docente de la sesion dicta la comision dentro de su institucion. */
export async function docenteAsignadoAComision(
  db: Db,
  usuario: string,
  inst: string,
  comision: string,
): Promise<boolean> {
  const f = await filas(db, `
SELECT COUNT(*)::text AS n FROM catalogo_comision c
JOIN acc_usuario u ON u.usuario = c.docente_usuario
WHERE c.id::text = $1 AND c.docente_usuario = $2 AND u.institucion_id = $3`,
  [comision, usuario, inst]);
  return Number(f[0]?.['n'] ?? 0) > 0;
}

/** inscripcionId -> alumno_id (seudonimo) de la solicitud de inscripcion, filtrado por tenant. */
export async function alumnosDeInscripciones(
  db: Db,
  institucionCodigo: string,
  inscripciones: readonly string[],
): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  if (inscripciones.length === 0) {
    return mapa;
  }
  const f = await filas(db, `
SELECT id::text AS inscripcion, alumno_id
FROM inscripcion_solicitud
WHERE institucion_id = $1 AND id::text = ANY($2::text[])`,
  [institucionCodigo, [...inscripciones]]);
  for (const r of f) {
    mapa.set(String(r['inscripcion']), String(r['alumno_id']));
  }
  return mapa;
}
