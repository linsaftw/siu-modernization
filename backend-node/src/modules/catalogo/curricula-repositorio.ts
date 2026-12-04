/**
 * Consultas SQL de carreras, planes, materias y correlatividades (G07). Portado de los repositorios JPA
 * CarreraRepository, PlanEstudiosRepository, MateriaRepository y CorrelatividadRepository.
 * SQL parametrizado; cada consulta se arma con join(' ') sobre fragmentos (sin espacios finales perdidos).
 */
import type { Consulta } from './repositorio.js';
import type { EstadoCarrera, EstadoPlan, TipoCorrelatividad, TipoMateria, Cuatrimestre } from './curricula-dominio.js';

function sql(...fragmentos: string[]): string {
  return fragmentos.join(' ');
}

export interface CarreraRow {
  id: number | string;
  institucion_codigo: string;
  codigo: string;
  nombre: string;
  titulo_otorgado: string;
  duracion_anios: number;
  estado: EstadoCarrera;
}

export interface PlanRow {
  id: number | string;
  carrera_id: number | string;
  codigo: string;
  descripcion: string;
  vigente_desde: string;
  estado: EstadoPlan;
  carga_horaria_total: number;
}

export interface MateriaRow {
  id: number | string;
  plan_id: number | string;
  codigo: string;
  nombre: string;
  anio: number;
  cuatrimestre: Cuatrimestre;
  tipo: TipoMateria;
  carga_horaria: number;
}

export interface CorrelatividadRow {
  id: number | string;
  materia_id: number | string;
  requiere_materia_id: number | string;
  tipo: TipoCorrelatividad;
}

const COLUMNAS_CARRERA = sql(
  'id, institucion_codigo, codigo, nombre, titulo_otorgado, duracion_anios, estado',
);

const COLUMNAS_PLAN = sql(
  'id, carrera_id, codigo, descripcion,',
  "to_char(vigente_desde, 'YYYY-MM-DD') AS vigente_desde,",
  'estado, carga_horaria_total',
);

const COLUMNAS_MATERIA = sql('id, plan_id, codigo, nombre, anio, cuatrimestre, tipo, carga_horaria');

const COLUMNAS_CORRELATIVIDAD = sql('c.id, c.materia_id, c.requiere_materia_id, c.tipo');

export async function carreraExisteCodigo(db: Consulta, institucion: string, codigo: string): Promise<boolean> {
  const r = await db.query<{ x: number }>(
    sql('SELECT 1 AS x FROM catalogo_carrera WHERE institucion_codigo = $1 AND codigo = $2'),
    [institucion, codigo],
  );
  return r.rows.length > 0;
}

export interface NuevaCarrera {
  readonly institucion: string;
  readonly codigo: string;
  readonly nombre: string;
  readonly tituloOtorgado: string;
  readonly duracionAnios: number;
  readonly estado: EstadoCarrera;
  readonly origen: string;
}

export async function insertarCarrera(db: Consulta, c: NuevaCarrera): Promise<number> {
  const r = await db.query<{ id: number | string }>(
    sql(
      'INSERT INTO catalogo_carrera',
      '(institucion_codigo, codigo, nombre, titulo_otorgado, duracion_anios, estado, origen)',
      'VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
    ),
    [c.institucion, c.codigo, c.nombre, c.tituloOtorgado, c.duracionAnios, c.estado, c.origen],
  );
  return Number(r.rows[0]?.id);
}

export async function listarCarreras(db: Consulta, institucion: string): Promise<CarreraRow[]> {
  const r = await db.query<CarreraRow>(
    sql(
      `SELECT ${COLUMNAS_CARRERA}`,
      'FROM catalogo_carrera WHERE institucion_codigo = $1 ORDER BY codigo ASC',
    ),
    [institucion],
  );
  return r.rows;
}

export async function obtenerCarrera(db: Consulta, id: number): Promise<CarreraRow | undefined> {
  const r = await db.query<CarreraRow>(
    sql(`SELECT ${COLUMNAS_CARRERA}`, 'FROM catalogo_carrera WHERE id = $1'),
    [id],
  );
  return r.rows[0];
}

export async function planExisteCodigo(db: Consulta, carreraId: number, codigo: string): Promise<boolean> {
  const r = await db.query<{ x: number }>(
    sql('SELECT 1 AS x FROM catalogo_plan_estudios WHERE carrera_id = $1 AND codigo = $2'),
    [carreraId, codigo],
  );
  return r.rows.length > 0;
}

export interface NuevoPlan {
  readonly carreraId: number;
  readonly codigo: string;
  readonly descripcion: string;
  readonly vigenteDesde: string;
  readonly estado: EstadoPlan;
  readonly cargaHorariaTotal: number;
}

export async function insertarPlan(db: Consulta, p: NuevoPlan): Promise<number> {
  const r = await db.query<{ id: number | string }>(
    sql(
      'INSERT INTO catalogo_plan_estudios',
      '(carrera_id, codigo, descripcion, vigente_desde, estado, carga_horaria_total)',
      'VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    ),
    [p.carreraId, p.codigo, p.descripcion, p.vigenteDesde, p.estado, p.cargaHorariaTotal],
  );
  return Number(r.rows[0]?.id);
}

export async function listarPlanes(db: Consulta, carreraId: number): Promise<PlanRow[]> {
  const r = await db.query<PlanRow>(
    sql(`SELECT ${COLUMNAS_PLAN}`, 'FROM catalogo_plan_estudios WHERE carrera_id = $1 ORDER BY codigo ASC'),
    [carreraId],
  );
  return r.rows;
}

export async function obtenerPlan(db: Consulta, id: number): Promise<PlanRow | undefined> {
  const r = await db.query<PlanRow>(
    sql(`SELECT ${COLUMNAS_PLAN}`, 'FROM catalogo_plan_estudios WHERE id = $1'),
    [id],
  );
  return r.rows[0];
}

export async function materiaExisteCodigo(db: Consulta, planId: number, codigo: string): Promise<boolean> {
  const r = await db.query<{ x: number }>(
    sql('SELECT 1 AS x FROM catalogo_materia WHERE plan_id = $1 AND codigo = $2'),
    [planId, codigo],
  );
  return r.rows.length > 0;
}

export interface NuevaMateria {
  readonly planId: number;
  readonly codigo: string;
  readonly nombre: string;
  readonly anio: number;
  readonly cuatrimestre: Cuatrimestre;
  readonly tipo: TipoMateria;
  readonly cargaHoraria: number;
}

export async function insertarMateria(db: Consulta, m: NuevaMateria): Promise<number> {
  const r = await db.query<{ id: number | string }>(
    sql(
      'INSERT INTO catalogo_materia',
      '(plan_id, codigo, nombre, anio, cuatrimestre, tipo, carga_horaria)',
      'VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
    ),
    [m.planId, m.codigo, m.nombre, m.anio, m.cuatrimestre, m.tipo, m.cargaHoraria],
  );
  return Number(r.rows[0]?.id);
}

export async function listarMaterias(db: Consulta, planId: number): Promise<MateriaRow[]> {
  const r = await db.query<MateriaRow>(
    sql(
      `SELECT ${COLUMNAS_MATERIA}`,
      'FROM catalogo_materia WHERE plan_id = $1 ORDER BY anio ASC, codigo ASC',
    ),
    [planId],
  );
  return r.rows;
}

/** Materia solo si pertenece al plan indicado (findByIdAndPlanId). */
export async function obtenerMateriaDelPlan(db: Consulta, id: number, planId: number): Promise<MateriaRow | undefined> {
  const r = await db.query<MateriaRow>(
    sql(`SELECT ${COLUMNAS_MATERIA}`, 'FROM catalogo_materia WHERE id = $1 AND plan_id = $2'),
    [id, planId],
  );
  return r.rows[0];
}

export async function correlatividadExiste(db: Consulta, materiaId: number, requiereId: number): Promise<boolean> {
  const r = await db.query<{ x: number }>(
    sql('SELECT 1 AS x FROM catalogo_correlatividad WHERE materia_id = $1 AND requiere_materia_id = $2'),
    [materiaId, requiereId],
  );
  return r.rows.length > 0;
}

export async function insertarCorrelatividad(
  db: Consulta,
  materiaId: number,
  requiereId: number,
  tipo: TipoCorrelatividad,
): Promise<number> {
  const r = await db.query<{ id: number | string }>(
    sql(
      'INSERT INTO catalogo_correlatividad (materia_id, requiere_materia_id, tipo)',
      'VALUES ($1, $2, $3) RETURNING id',
    ),
    [materiaId, requiereId, tipo],
  );
  return Number(r.rows[0]?.id);
}

/** Aristas de todas las materias del plan (findByPlanId: join con materia, orden por id). */
export async function listarCorrelatividadesDelPlan(db: Consulta, planId: number): Promise<CorrelatividadRow[]> {
  const r = await db.query<CorrelatividadRow>(
    sql(
      `SELECT ${COLUMNAS_CORRELATIVIDAD}`,
      'FROM catalogo_correlatividad c, catalogo_materia m',
      'WHERE c.materia_id = m.id AND m.plan_id = $1 ORDER BY c.id',
    ),
    [planId],
  );
  return r.rows;
}
