/**
 * Acceso SQL al esquema sim_* (V900). Todo el SQL del modulo vive aqui, con parametros $n.
 * Cada funcion recibe el TxClient de la transaccion en curso (nunca pool.query).
 */
import type { TxClient } from '../../platform/db/pool.js';
import { Dec } from './decimal.js';
import type {
  ComisionVista, CorridaVista, DocenteVista, EscenarioVista, RestriccionVista, TipoRestriccion,
} from './modelo.js';

const SQL_ESCENARIO = 'SELECT id, institucion_codigo, periodo, nombre, semanas_dictado, costo_hora_referencia, '
  + 'incertidumbre, version, creado_en FROM sim_escenario';

const SQL_COMISION = 'SELECT c.id, c.materia_codigo, c.comision_codigo, c.cupo_maximo, c.alumnos_esperados, '
  + 'c.horas_frente_semana, c.horas_no_docentes_semana, d.codigo AS docente_codigo '
  + 'FROM sim_comision c LEFT JOIN sim_docente d ON d.id = c.docente_id';

const SQL_CORRIDA = 'SELECT id, escenario_version, hash_entradas, horas_contratadas_total, horas_asignadas_semana, '
  + 'costo_base, violaciones, creado_en FROM sim_corrida';

interface FilaEscenario {
  id: string;
  institucion_codigo: string;
  periodo: string;
  nombre: string;
  semanas_dictado: number;
  costo_hora_referencia: string;
  incertidumbre: string;
  version: string;
  creado_en: Date;
}

interface FilaDocente {
  id: string;
  codigo: string;
  horas_contratadas: string;
  horas_reportadas: string | null;
}

interface FilaComision {
  id: string;
  materia_codigo: string;
  comision_codigo: string;
  cupo_maximo: number;
  alumnos_esperados: number;
  horas_frente_semana: string;
  horas_no_docentes_semana: string;
  docente_codigo: string | null;
}

interface FilaRestriccion {
  id: string;
  tipo: TipoRestriccion;
  materia_codigo: string | null;
  valor: string;
}

interface FilaCorrida {
  id: string;
  escenario_version: string;
  hash_entradas: string;
  horas_contratadas_total: string;
  horas_asignadas_semana: string;
  costo_base: string;
  violaciones: number;
  creado_en: Date;
}

async function filas<T>(tx: TxClient, sql: string, valores: readonly unknown[]): Promise<T[]> {
  const r = (await tx.query(sql, valores)) as { rows: T[] };
  return r.rows;
}

async function afectadas(tx: TxClient, sql: string, valores: readonly unknown[]): Promise<number> {
  const r = (await tx.query(sql, valores)) as { rowCount: number | null };
  return r.rowCount ?? 0;
}

function decimalONull(v: string | null): Dec | null {
  return v === null ? null : Dec.of(v);
}

function mapEscenario(f: FilaEscenario): EscenarioVista {
  return {
    id: f.id,
    institucion: f.institucion_codigo,
    periodo: f.periodo,
    nombre: f.nombre,
    semanasDictado: f.semanas_dictado,
    costoHoraReferencia: Dec.of(f.costo_hora_referencia),
    incertidumbre: Dec.of(f.incertidumbre),
    version: Number(f.version),
    creadoEn: f.creado_en.toISOString(),
  };
}

function mapDocente(f: FilaDocente): DocenteVista {
  return {
    id: f.id,
    codigo: f.codigo,
    horasContratadas: Dec.of(f.horas_contratadas),
    horasReportadas: decimalONull(f.horas_reportadas),
  };
}

function mapComision(f: FilaComision): ComisionVista {
  return {
    id: f.id,
    materia: f.materia_codigo,
    comision: f.comision_codigo,
    cupoMaximo: f.cupo_maximo,
    alumnosEsperados: f.alumnos_esperados,
    horasFrenteSemana: Dec.of(f.horas_frente_semana),
    horasNoDocentesSemana: Dec.of(f.horas_no_docentes_semana),
    docenteCodigo: f.docente_codigo,
  };
}

function mapRestriccion(f: FilaRestriccion): RestriccionVista {
  return { id: f.id, tipo: f.tipo, materia: f.materia_codigo, valor: Dec.of(f.valor) };
}

function mapCorrida(f: FilaCorrida): CorridaVista {
  return {
    id: f.id,
    escenarioVersion: Number(f.escenario_version),
    hashEntradas: f.hash_entradas,
    horasContratadasTotal: Dec.of(f.horas_contratadas_total),
    horasAsignadasSemana: Dec.of(f.horas_asignadas_semana),
    costoBase: Dec.of(f.costo_base),
    violaciones: f.violaciones,
    creadoEn: f.creado_en.toISOString(),
  };
}

export interface NuevoEscenario {
  readonly id: string;
  readonly institucion: string;
  readonly periodo: string;
  readonly nombre: string;
  readonly semanas: number;
  readonly costo: Dec;
  readonly incertidumbre: Dec;
}

export async function insertarEscenario(tx: TxClient, e: NuevoEscenario): Promise<void> {
  await tx.query(
    'INSERT INTO sim_escenario (id, institucion_codigo, periodo, nombre, semanas_dictado, '
      + 'costo_hora_referencia, incertidumbre) VALUES ($1, $2, $3, $4, $5, $6, $7)',
    [e.id, e.institucion, e.periodo, e.nombre, e.semanas, e.costo.toPlainString(), e.incertidumbre.toPlainString()],
  );
}

export async function buscarEscenario(tx: TxClient, id: string, bloquear: boolean): Promise<EscenarioVista | null> {
  // Bloqueo de fila: serializa escrituras del mismo escenario y el calculo persistido.
  const sql = `${SQL_ESCENARIO} WHERE id = $1${bloquear ? ' FOR UPDATE' : ''}`;
  const rows = await filas<FilaEscenario>(tx, sql, [id]);
  const f = rows[0];
  return f === undefined ? null : mapEscenario(f);
}

export async function listarEscenarios(
  tx: TxClient, institucion: string | null, periodo: string | null,
): Promise<EscenarioVista[]> {
  let sql = `${SQL_ESCENARIO} WHERE 1 = 1`;
  const valores: string[] = [];
  if (institucion !== null) {
    valores.push(institucion);
    sql += ` AND institucion_codigo = $${valores.length}`;
  }
  if (periodo !== null) {
    valores.push(periodo);
    sql += ` AND periodo = $${valores.length}`;
  }
  sql += ' ORDER BY institucion_codigo, periodo, nombre';
  return (await filas<FilaEscenario>(tx, sql, valores)).map(mapEscenario);
}

export async function incrementarVersion(tx: TxClient, escenarioId: string): Promise<void> {
  await tx.query('UPDATE sim_escenario SET version = version + 1 WHERE id = $1', [escenarioId]);
}

export async function insertarDocente(
  tx: TxClient, id: string, escenarioId: string, codigo: string, contratadas: Dec, reportadas: Dec | null,
): Promise<void> {
  await tx.query(
    'INSERT INTO sim_docente (id, escenario_id, codigo, horas_contratadas, horas_reportadas) '
      + 'VALUES ($1, $2, $3, $4, $5)',
    [id, escenarioId, codigo, contratadas.toPlainString(), reportadas?.toPlainString() ?? null],
  );
}

export async function buscarDocenteId(tx: TxClient, escenarioId: string, codigo: string): Promise<string | null> {
  const rows = await filas<{ id: string }>(tx,
    'SELECT id FROM sim_docente WHERE escenario_id = $1 AND codigo = $2', [escenarioId, codigo]);
  return rows[0]?.id ?? null;
}

export async function listarDocentes(tx: TxClient, escenarioId: string): Promise<DocenteVista[]> {
  const rows = await filas<FilaDocente>(tx,
    'SELECT id, codigo, horas_contratadas, horas_reportadas FROM sim_docente WHERE escenario_id = $1 ORDER BY codigo',
    [escenarioId]);
  return rows.map(mapDocente);
}

export async function insertarComision(
  tx: TxClient, id: string, escenarioId: string, c: {
    materia: string; comision: string; cupo: number; alumnos: number;
    frente: Dec; noDocentes: Dec; docenteId: string | null;
  },
): Promise<void> {
  await tx.query(
    'INSERT INTO sim_comision (id, escenario_id, materia_codigo, comision_codigo, cupo_maximo, '
      + 'alumnos_esperados, horas_frente_semana, horas_no_docentes_semana, docente_id) '
      + 'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [id, escenarioId, c.materia, c.comision, c.cupo, c.alumnos,
      c.frente.toPlainString(), c.noDocentes.toPlainString(), c.docenteId],
  );
}

/** Devuelve las filas afectadas: 0 si la comision no pertenece al escenario. */
export function reasignarComision(
  tx: TxClient, escenarioId: string, comisionId: string, docenteId: string | null,
): Promise<number> {
  return afectadas(tx,
    'UPDATE sim_comision SET docente_id = $1 WHERE id = $2 AND escenario_id = $3',
    [docenteId, comisionId, escenarioId]);
}

export async function buscarComision(tx: TxClient, escenarioId: string, comisionId: string): Promise<ComisionVista | null> {
  const rows = await filas<FilaComision>(tx, `${SQL_COMISION} WHERE c.escenario_id = $1 AND c.id = $2`,
    [escenarioId, comisionId]);
  const f = rows[0];
  return f === undefined ? null : mapComision(f);
}

export async function listarComisiones(tx: TxClient, escenarioId: string): Promise<ComisionVista[]> {
  const rows = await filas<FilaComision>(tx,
    `${SQL_COMISION} WHERE c.escenario_id = $1 ORDER BY c.materia_codigo, c.comision_codigo`, [escenarioId]);
  return rows.map(mapComision);
}

export async function insertarRestriccion(
  tx: TxClient, id: string, escenarioId: string, tipo: TipoRestriccion, materia: string | null, valor: Dec,
): Promise<void> {
  await tx.query(
    'INSERT INTO sim_restriccion (id, escenario_id, tipo, materia_codigo, valor) VALUES ($1, $2, $3, $4, $5)',
    [id, escenarioId, tipo, materia, valor.toPlainString()],
  );
}

export async function listarRestricciones(tx: TxClient, escenarioId: string): Promise<RestriccionVista[]> {
  const rows = await filas<FilaRestriccion>(tx,
    'SELECT id, tipo, materia_codigo, valor FROM sim_restriccion WHERE escenario_id = $1 '
      + 'ORDER BY tipo, materia_codigo, valor', [escenarioId]);
  return rows.map(mapRestriccion);
}

export async function insertarCorrida(tx: TxClient, id: string, escenarioId: string, c: {
  version: number; hash: string; contratadas: Dec; asignadasSemana: Dec; costoBase: Dec; violaciones: number;
}): Promise<void> {
  await tx.query(
    'INSERT INTO sim_corrida (id, escenario_id, escenario_version, hash_entradas, horas_contratadas_total, '
      + 'horas_asignadas_semana, costo_base, violaciones) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
    [id, escenarioId, c.version, c.hash, c.contratadas.toPlainString(),
      c.asignadasSemana.toPlainString(), c.costoBase.toPlainString(), c.violaciones],
  );
}

export async function buscarCorrida(tx: TxClient, id: string): Promise<CorridaVista | null> {
  const rows = await filas<FilaCorrida>(tx, `${SQL_CORRIDA} WHERE id = $1`, [id]);
  const f = rows[0];
  return f === undefined ? null : mapCorrida(f);
}

export async function listarCorridas(tx: TxClient, escenarioId: string): Promise<CorridaVista[]> {
  const rows = await filas<FilaCorrida>(tx,
    `${SQL_CORRIDA} WHERE escenario_id = $1 ORDER BY creado_en DESC, id`, [escenarioId]);
  return rows.map(mapCorrida);
}
