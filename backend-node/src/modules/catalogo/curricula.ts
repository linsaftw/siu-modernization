/**
 * Carreras, planes, materias y correlatividades (G07) bajo /api/demo/v1/catalogo.
 * Portado de CurriculaController.java y CurriculaService.java. Las reglas viven aca, no en las rutas.
 * Cada operacion corre en una transaccion con el mismo client (withTransaction de la plataforma).
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { withTransaction, type ConnectablePool } from '../../platform/db/pool.js';
import { consultaDesde } from './repositorio.js';
import { conflicto, noEncontrado, reglaDeNegocio, solicitudInvalida } from './problema.js';
import {
  alcanza,
  evaluarCursada,
  grafoDesdeAristas,
  validarAgregarCorrelatividad,
  validarCrearCarrera,
  validarCrearMateria,
  validarCrearPlan,
  validarEvaluarCursada,
  type AgregarCorrelatividadEntrada,
  type CrearCarreraEntrada,
  type CrearMateriaEntrada,
  type CrearPlanEntrada,
  type EstadoCarrera,
  type EstadoPlan,
  type EvaluacionCursada,
  type EvaluarCursadaEntrada,
  type MateriaEvaluable,
  type TipoCorrelatividad,
  type TipoMateria,
} from './curricula-dominio.js';
import type { Cuatrimestre } from './dominio.js';
import {
  carreraExisteCodigo,
  correlatividadExiste,
  insertarCarrera,
  insertarCorrelatividad,
  insertarMateria,
  insertarPlan,
  listarCarreras as listarCarrerasRepo,
  listarCorrelatividadesDelPlan,
  listarMaterias as listarMateriasRepo,
  listarPlanes as listarPlanesRepo,
  materiaExisteCodigo,
  obtenerCarrera,
  obtenerMateriaDelPlan,
  obtenerPlan,
  planExisteCodigo,
  type CarreraRow,
  type CorrelatividadRow,
  type MateriaRow,
  type PlanRow,
} from './curricula-repositorio.js';
import type { Consulta } from './repositorio.js';
import { CatalogoError } from './problema.js';

/** Origen por defecto de carreras cargadas por la API. El seeder usa 'SEED-2027'. */
export const ORIGEN_MANUAL = 'MANUAL';

export const CURRICULA_PREFIJO = '/api/demo/v1/catalogo';

export interface CarreraDto {
  readonly id: number;
  readonly institucion: string;
  readonly codigo: string;
  readonly nombre: string;
  readonly tituloOtorgado: string;
  readonly duracionAnios: number;
  readonly estado: EstadoCarrera;
}

export interface PlanDto {
  readonly id: number;
  readonly carreraId: number;
  readonly codigo: string;
  readonly descripcion: string;
  readonly vigenteDesde: string;
  readonly estado: EstadoPlan;
  readonly cargaHorariaTotal: number;
}

export interface MateriaDto {
  readonly id: number;
  readonly planId: number;
  readonly codigo: string;
  readonly nombre: string;
  readonly anio: number;
  readonly cuatrimestre: Cuatrimestre;
  readonly tipo: TipoMateria;
  readonly cargaHoraria: number;
}

export interface CorrelatividadDto {
  readonly id: number;
  readonly materiaId: number;
  readonly requiereMateriaId: number;
  readonly tipo: TipoCorrelatividad;
}

export type { EvaluacionCursada as EvaluacionCursadaDto };

function aCarreraDto(c: CarreraRow): CarreraDto {
  return {
    id: Number(c.id),
    institucion: c.institucion_codigo,
    codigo: c.codigo,
    nombre: c.nombre,
    tituloOtorgado: c.titulo_otorgado,
    duracionAnios: c.duracion_anios,
    estado: c.estado,
  };
}

function aPlanDto(p: PlanRow): PlanDto {
  return {
    id: Number(p.id),
    carreraId: Number(p.carrera_id),
    codigo: p.codigo,
    descripcion: p.descripcion,
    vigenteDesde: p.vigente_desde,
    estado: p.estado,
    cargaHorariaTotal: p.carga_horaria_total,
  };
}

function aMateriaDto(m: MateriaRow): MateriaDto {
  return {
    id: Number(m.id),
    planId: Number(m.plan_id),
    codigo: m.codigo,
    nombre: m.nombre,
    anio: m.anio,
    cuatrimestre: m.cuatrimestre,
    tipo: m.tipo,
    cargaHoraria: m.carga_horaria,
  };
}

function aCorrelatividadDto(c: CorrelatividadRow): CorrelatividadDto {
  return {
    id: Number(c.id),
    materiaId: Number(c.materia_id),
    requiereMateriaId: Number(c.requiere_materia_id),
    tipo: c.tipo,
  };
}

async function carreraOError(db: Consulta, id: number): Promise<CarreraRow> {
  const carrera = await obtenerCarrera(db, id);
  if (carrera === undefined) {
    throw noEncontrado('Carrera', id);
  }
  return carrera;
}

async function planOError(db: Consulta, id: number): Promise<PlanRow> {
  const plan = await obtenerPlan(db, id);
  if (plan === undefined) {
    throw noEncontrado('Plan', id);
  }
  return plan;
}

/** Materia que debe pertenecer al plan; si no, 422 (materiaDelPlan en Java). */
async function materiaDelPlanOError(db: Consulta, planId: number, materiaId: number, planCodigo: string): Promise<MateriaRow> {
  const materia = await obtenerMateriaDelPlan(db, materiaId, planId);
  if (materia === undefined) {
    throw reglaDeNegocio(`La materia ${materiaId} no pertenece al plan ${planCodigo}`);
  }
  return materia;
}

/** Ids de la lista deben pertenecer al plan (idsDelPlan en Java). */
function idsDelPlan(ids: readonly (number | null)[], delPlan: ReadonlyMap<number, MateriaEvaluable>): Set<number> {
  const out = new Set<number>();
  for (const id of ids) {
    if (id === null || !delPlan.has(id)) {
      throw reglaDeNegocio(`La materia ${id === null ? 'null' : id} no pertenece al plan`);
    }
    out.add(id);
  }
  return out;
}

export async function crearCarreraSobre(
  pool: ConnectablePool,
  institucion: string,
  r: CrearCarreraEntrada,
  origen: string = ORIGEN_MANUAL,
): Promise<CarreraDto> {
  return withTransaction(pool, async (tx) => {
    const db = consultaDesde(tx);
    if (await carreraExisteCodigo(db, institucion, r.codigo)) {
      throw conflicto(`Ya existe la carrera ${r.codigo}`);
    }
    const id = await insertarCarrera(db, {
      institucion,
      codigo: r.codigo,
      nombre: r.nombre,
      tituloOtorgado: r.tituloOtorgado,
      duracionAnios: r.duracionAnios,
      estado: 'ACTIVA',
      origen,
    });
    return aCarreraDto(await carreraOError(db, id));
  });
}

export async function listarCarrerasSobre(pool: ConnectablePool, institucion: string): Promise<CarreraDto[]> {
  return withTransaction(pool, async (tx) => (await listarCarrerasRepo(consultaDesde(tx), institucion)).map(aCarreraDto));
}

export async function crearPlanSobre(pool: ConnectablePool, carreraId: number, r: CrearPlanEntrada): Promise<PlanDto> {
  return withTransaction(pool, async (tx) => {
    const db = consultaDesde(tx);
    const carrera = await carreraOError(db, carreraId);
    if (await planExisteCodigo(db, Number(carrera.id), r.codigo)) {
      throw conflicto(`Ya existe el plan ${r.codigo} en la carrera`);
    }
    const id = await insertarPlan(db, {
      carreraId: Number(carrera.id),
      codigo: r.codigo,
      descripcion: r.descripcion,
      vigenteDesde: r.vigenteDesde,
      estado: r.estado,
      cargaHorariaTotal: r.cargaHorariaTotal,
    });
    return aPlanDto(await planOError(db, id));
  });
}

export async function listarPlanesSobre(pool: ConnectablePool, carreraId: number): Promise<PlanDto[]> {
  return withTransaction(pool, async (tx) => {
    const db = consultaDesde(tx);
    const carrera = await carreraOError(db, carreraId);
    return (await listarPlanesRepo(db, Number(carrera.id))).map(aPlanDto);
  });
}

export async function crearMateriaSobre(pool: ConnectablePool, planId: number, r: CrearMateriaEntrada): Promise<MateriaDto> {
  return withTransaction(pool, async (tx) => {
    const db = consultaDesde(tx);
    const plan = await planOError(db, planId);
    if (await materiaExisteCodigo(db, Number(plan.id), r.codigo)) {
      throw conflicto(`Ya existe la materia ${r.codigo} en el plan`);
    }
    const id = await insertarMateria(db, {
      planId: Number(plan.id),
      codigo: r.codigo,
      nombre: r.nombre,
      anio: r.anio,
      cuatrimestre: r.cuatrimestre,
      tipo: r.tipo,
      cargaHoraria: r.cargaHoraria,
    });
    const creada = await obtenerMateriaDelPlan(db, id, Number(plan.id));
    if (creada === undefined) {
      throw noEncontrado('Materia', id);
    }
    return aMateriaDto(creada);
  });
}

export async function listarMateriasSobre(pool: ConnectablePool, planId: number): Promise<MateriaDto[]> {
  return withTransaction(pool, async (tx) => {
    const db = consultaDesde(tx);
    const plan = await planOError(db, planId);
    return (await listarMateriasRepo(db, Number(plan.id))).map(aMateriaDto);
  });
}

/**
 * Agrega una correlatividad materia -> requiere. Rechaza: materias de otro plan, autorreferencia, duplicados
 * y cualquier arista que cierre un ciclo (si requiere ya depende de materia, la nueva arista haria un bucle).
 */
export async function agregarCorrelatividadSobre(
  pool: ConnectablePool,
  planId: number,
  r: AgregarCorrelatividadEntrada,
): Promise<CorrelatividadDto> {
  return withTransaction(pool, async (tx) => {
    const db = consultaDesde(tx);
    const plan = await planOError(db, planId);
    const planIdNum = Number(plan.id);
    const materia = await materiaDelPlanOError(db, planIdNum, r.materiaId, plan.codigo);
    const requiere = await materiaDelPlanOError(db, planIdNum, r.requiereMateriaId, plan.codigo);
    if (Number(materia.id) === Number(requiere.id)) {
      throw solicitudInvalida('Una materia no puede ser correlativa de si misma');
    }
    if (await correlatividadExiste(db, Number(materia.id), Number(requiere.id))) {
      throw conflicto('La correlatividad ya existe');
    }
    const aristas = await listarCorrelatividadesDelPlan(db, planIdNum);
    const grafo = grafoDesdeAristas(aristas.map((a) => ({
      materiaId: Number(a.materia_id),
      requiereMateriaId: Number(a.requiere_materia_id),
    })));
    if (alcanza(Number(requiere.id), Number(materia.id), grafo)) {
      throw reglaDeNegocio(`La correlatividad ${materia.codigo} -> ${requiere.codigo} cierra un ciclo`);
    }
    const id = await insertarCorrelatividad(db, Number(materia.id), Number(requiere.id), r.tipo);
    return { id, materiaId: Number(materia.id), requiereMateriaId: Number(requiere.id), tipo: r.tipo };
  });
}

export async function listarCorrelatividadesSobre(pool: ConnectablePool, planId: number): Promise<CorrelatividadDto[]> {
  return withTransaction(pool, async (tx) => {
    const db = consultaDesde(tx);
    const plan = await planOError(db, planId);
    return (await listarCorrelatividadesDelPlan(db, Number(plan.id))).map(aCorrelatividadDto);
  });
}

/** Evaluacion de cursada: solo ids de materias, sin datos personales del alumno. */
export async function evaluarCursadaSobre(
  pool: ConnectablePool,
  planId: number,
  r: EvaluarCursadaEntrada,
): Promise<EvaluacionCursada> {
  return withTransaction(pool, async (tx) => {
    const db = consultaDesde(tx);
    const plan = await planOError(db, planId);
    const planIdNum = Number(plan.id);
    const objetivo = await materiaDelPlanOError(db, planIdNum, r.materiaId, plan.codigo);
    const delPlan = new Map<number, MateriaEvaluable>();
    for (const m of await listarMateriasRepo(db, planIdNum)) {
      delPlan.set(Number(m.id), { id: Number(m.id), codigo: m.codigo, nombre: m.nombre });
    }
    const regulares = idsDelPlan(r.regulares, delPlan);
    const aprobadas = idsDelPlan(r.aprobadas, delPlan);
    const aristas = (await listarCorrelatividadesDelPlan(db, planIdNum)).map((a) => ({
      materiaId: Number(a.materia_id),
      requiereMateriaId: Number(a.requiere_materia_id),
      tipo: a.tipo,
    }));
    return evaluarCursada(Number(objetivo.id), aristas, delPlan, regulares, aprobadas);
  });
}

/** Registra las rutas de carreras/planes/materias/correlatividades/evaluacion en el plugin de catalogo. */
export function registrarRutasCurricula(
  app: FastifyInstance,
  opciones: { readonly pool: ConnectablePool; readonly institucion: string },
): void {
  const { pool, institucion } = opciones;
  const p = CURRICULA_PREFIJO;

  app.post(`${p}/carreras`, async (request, reply) => {
    const dto = await crearCarreraSobre(pool, institucion, validarCrearCarrera(request.body));
    return reply.code(201).send(dto);
  });

  app.get(`${p}/carreras`, async () => listarCarrerasSobre(pool, institucion));

  app.post(`${p}/carreras/:carreraId/planes`, async (request, reply) => {
    const dto = await crearPlanSobre(pool, parseParam(request, 'carreraId'), validarCrearPlan(request.body));
    return reply.code(201).send(dto);
  });

  app.get(`${p}/carreras/:carreraId/planes`, async (request) =>
    listarPlanesSobre(pool, parseParam(request, 'carreraId')));

  app.post(`${p}/planes/:planId/materias`, async (request, reply) => {
    const dto = await crearMateriaSobre(pool, parseParam(request, 'planId'), validarCrearMateria(request.body));
    return reply.code(201).send(dto);
  });

  app.get(`${p}/planes/:planId/materias`, async (request) =>
    listarMateriasSobre(pool, parseParam(request, 'planId')));

  app.post(`${p}/planes/:planId/correlativas`, async (request, reply) => {
    const dto = await agregarCorrelatividadSobre(
      pool,
      parseParam(request, 'planId'),
      validarAgregarCorrelatividad(request.body),
    );
    return reply.code(201).send(dto);
  });

  app.get(`${p}/planes/:planId/correlativas`, async (request) =>
    listarCorrelatividadesSobre(pool, parseParam(request, 'planId')));

  app.post(`${p}/planes/:planId/evaluacion-cursada`, async (request) =>
    evaluarCursadaSobre(pool, parseParam(request, 'planId'), validarEvaluarCursada(request.body)));
}

function parseParam(request: FastifyRequest, nombre: string): number {
  const valor = (request.params as Record<string, string>)[nombre] ?? '';
  if (!/^\d{1,15}$/.test(valor)) {
    throw new CatalogoError(400, 'Solicitud invalida', 'Identificador invalido');
  }
  return Number(valor);
}
