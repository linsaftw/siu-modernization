/**
 * Consultas SQL de la oferta del catalogo (periodos, comisiones, cupos). SQL explicito con parametros pg.
 * Las fechas se formatean en SQL (to_char) para no depender de parsers globales de pg.
 * Cada consulta se arma con join(' ') sobre fragmentos: no hay espacios finales que perder.
 */
import type { TxClient } from '../../platform/db/pool.js';
import type { Cuatrimestre, EstadoComision, Turno } from './dominio.js';

export interface Consulta {
  query<R>(text: string, values?: readonly unknown[]): Promise<{ rows: R[]; rowCount: number | null }>;
}

/** Adapta el TxClient de la plataforma (query devuelve unknown) a Consulta tipada. */
export function consultaDesde(tx: TxClient): Consulta {
  return {
    query: async <R>(text: string, values?: readonly unknown[]) =>
      (await tx.query(text, values)) as { rows: R[]; rowCount: number | null },
  };
}

function sql(...fragmentos: string[]): string {
  return fragmentos.join(' ');
}

export interface PeriodoRow {
  id: number | string;
  codigo: string;
  anio: number;
  cuatrimestre: Cuatrimestre;
  inicio_inscripcion: string;
  fin_inscripcion: string;
  inicio_clases: string;
  fin_clases: string;
  fin_examenes: string;
}

const COLUMNAS_PERIODO = sql(
  'id, codigo, anio, cuatrimestre,',
  "to_char(inicio_inscripcion, 'YYYY-MM-DD') AS inicio_inscripcion,",
  "to_char(fin_inscripcion, 'YYYY-MM-DD') AS fin_inscripcion,",
  "to_char(inicio_clases, 'YYYY-MM-DD') AS inicio_clases,",
  "to_char(fin_clases, 'YYYY-MM-DD') AS fin_clases,",
  "to_char(fin_examenes, 'YYYY-MM-DD') AS fin_examenes",
);

export async function existePeriodoPorCodigo(db: Consulta, codigo: string): Promise<boolean> {
  const r = await db.query<{ x: number }>(
    sql('SELECT 1 AS x FROM catalogo_periodo_lectivo WHERE codigo = $1'),
    [codigo],
  );
  return r.rows.length > 0;
}

export async function insertarPeriodo(
  db: Consulta,
  p: {
    codigo: string;
    anio: number;
    cuatrimestre: Cuatrimestre;
    inicioInscripcion: string;
    finInscripcion: string;
    inicioClases: string;
    finClases: string;
    finExamenes: string;
  },
): Promise<number> {
  const r = await db.query<{ id: number | string }>(
    sql(
      'INSERT INTO catalogo_periodo_lectivo',
      '(codigo, anio, cuatrimestre, inicio_inscripcion, fin_inscripcion, inicio_clases, fin_clases, fin_examenes)',
      'VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
    ),
    [p.codigo, p.anio, p.cuatrimestre, p.inicioInscripcion, p.finInscripcion, p.inicioClases, p.finClases, p.finExamenes],
  );
  return Number(r.rows[0]?.id);
}

export async function listarPeriodos(db: Consulta): Promise<PeriodoRow[]> {
  const r = await db.query<PeriodoRow>(
    sql(`SELECT ${COLUMNAS_PERIODO}`, 'FROM catalogo_periodo_lectivo ORDER BY codigo ASC'),
  );
  return r.rows;
}

export async function existePeriodoPorId(db: Consulta, id: number): Promise<boolean> {
  const r = await db.query<{ x: number }>(
    sql('SELECT 1 AS x FROM catalogo_periodo_lectivo WHERE id = $1'),
    [id],
  );
  return r.rows.length > 0;
}

export async function cuatrimestreDePeriodo(db: Consulta, id: number): Promise<Cuatrimestre | undefined> {
  const r = await db.query<{ cuatrimestre: Cuatrimestre }>(
    sql('SELECT cuatrimestre FROM catalogo_periodo_lectivo WHERE id = $1'),
    [id],
  );
  return r.rows[0]?.cuatrimestre;
}

export async function cuatrimestreDeMateria(db: Consulta, id: number): Promise<Cuatrimestre | undefined> {
  const r = await db.query<{ cuatrimestre: Cuatrimestre }>(
    sql('SELECT cuatrimestre FROM catalogo_materia WHERE id = $1'),
    [id],
  );
  return r.rows[0]?.cuatrimestre;
}

export async function existeComisionPorCodigo(
  db: Consulta,
  materiaId: number,
  periodoId: number,
  codigo: string,
): Promise<boolean> {
  const r = await db.query<{ x: number }>(
    sql('SELECT 1 AS x FROM catalogo_comision WHERE materia_id = $1 AND periodo_id = $2 AND codigo = $3'),
    [materiaId, periodoId, codigo],
  );
  return r.rows.length > 0;
}

export async function insertarComision(
  db: Consulta,
  c: {
    materiaId: number;
    periodoId: number;
    codigo: string;
    turno: Turno;
    sede: string;
    dias: string;
    horaInicio: string;
    horaFin: string;
    docenteSintetico: string;
    cupoTotal: number;
  },
): Promise<number> {
  // cupo_ocupado queda en su DEFAULT 0 y estado en 'ABIERTA', igual que el constructor Java.
  const r = await db.query<{ id: number | string }>(
    sql(
      'INSERT INTO catalogo_comision',
      '(materia_id, periodo_id, codigo, turno, sede, dias, hora_inicio, hora_fin, docente_sintetico, cupo_total, estado)',
      "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'ABIERTA') RETURNING id",
    ),
    [c.materiaId, c.periodoId, c.codigo, c.turno, c.sede, c.dias, c.horaInicio, c.horaFin, c.docenteSintetico, c.cupoTotal],
  );
  return Number(r.rows[0]?.id);
}

export interface ComisionRow {
  id: number | string;
  materia_id: number | string;
  periodo_id: number | string;
  codigo: string;
  turno: Turno;
  sede: string;
  dias: string;
  hora_inicio: string;
  hora_fin: string;
  docente_sintetico: string;
  cupo_total: number;
  cupo_ocupado: number;
  estado: EstadoComision;
}

const COLUMNAS_COMISION = sql(
  'id, materia_id, periodo_id, codigo, turno, sede, dias,',
  "to_char(hora_inicio, 'HH24:MI:SS') AS hora_inicio,",
  "to_char(hora_fin, 'HH24:MI:SS') AS hora_fin,",
  'docente_sintetico, cupo_total, cupo_ocupado, estado',
);

export async function listarComisionesPorPeriodo(
  db: Consulta,
  periodoId: number,
  materiaId: number | undefined,
): Promise<ComisionRow[]> {
  if (materiaId === undefined) {
    const r = await db.query<ComisionRow>(
      sql(`SELECT ${COLUMNAS_COMISION}`, 'FROM catalogo_comision WHERE periodo_id = $1',
        'ORDER BY materia_id ASC, codigo ASC'),
      [periodoId],
    );
    return r.rows;
  }
  const r = await db.query<ComisionRow>(
    sql(`SELECT ${COLUMNAS_COMISION}`, 'FROM catalogo_comision WHERE periodo_id = $1 AND materia_id = $2',
      'ORDER BY codigo ASC'),
    [periodoId, materiaId],
  );
  return r.rows;
}

export async function obtenerComisionPorId(db: Consulta, id: number): Promise<ComisionRow | undefined> {
  const r = await db.query<ComisionRow>(
    sql(`SELECT ${COLUMNAS_COMISION}`, 'FROM catalogo_comision WHERE id = $1'),
    [id],
  );
  return r.rows[0];
}

/** UPDATE condicional: toma el bloqueo de fila; devuelve 1 solo si queda cupo y la comision esta abierta. */
export async function reservarCupoAtomico(db: Consulta, id: number): Promise<number> {
  const r = await db.query<never>(
    sql(
      'UPDATE catalogo_comision SET cupo_ocupado = cupo_ocupado + 1',
      'WHERE id = $1 AND estado = $2 AND cupo_ocupado < cupo_total',
    ),
    [id, 'ABIERTA'],
  );
  return r.rowCount ?? 0;
}

/** Liberacion atomica: nunca baja el contador por debajo de cero. */
export async function liberarCupoAtomico(db: Consulta, id: number): Promise<number> {
  const r = await db.query<never>(
    sql('UPDATE catalogo_comision SET cupo_ocupado = cupo_ocupado - 1 WHERE id = $1 AND cupo_ocupado > 0'),
    [id],
  );
  return r.rowCount ?? 0;
}

export async function comisionesDeDocente(db: Consulta, usuario: string): Promise<ComisionRow[]> {
  const r = await db.query<ComisionRow>(
    sql(
      `SELECT ${COLUMNAS_COMISION}`,
      'FROM catalogo_comision WHERE docente_usuario = $1',
      'ORDER BY periodo_id ASC, materia_id ASC, codigo ASC',
    ),
    [usuario],
  );
  return r.rows;
}

/** Nombres de materias solo para los ids pedidos (Java cargaba todas; el resultado es el mismo). */
export async function nombresDeMaterias(db: Consulta, ids: readonly number[]): Promise<Map<number, string>> {
  const mapa = new Map<number, string>();
  if (ids.length === 0) return mapa;
  const r = await db.query<{ id: number | string; nombre: string }>(
    sql('SELECT id, nombre FROM catalogo_materia WHERE id = ANY($1::bigint[])'),
    [ids],
  );
  for (const row of r.rows) mapa.set(Number(row.id), row.nombre);
  return mapa;
}

/** Ids de materias requeridas por una materia (correlatividades), en orden de id. */
export async function requeridasDe(db: Consulta, materiaId: number): Promise<number[]> {
  const r = await db.query<{ requiere: number | string }>(
    sql(
      'SELECT requiere_materia_id AS requiere FROM catalogo_correlatividad',
      'WHERE materia_id = $1 ORDER BY id ASC',
    ),
    [materiaId],
  );
  return r.rows.map((row) => Number(row.requiere));
}
