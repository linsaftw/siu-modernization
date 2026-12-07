/**
 * Plugin Fastify de solo lectura para el panel de la fabrica (rol administrador y tenant reales).
 *
 * Rutas existentes:
 * GET /api/demo/v1/factory/estado     informe del ultimo run (InformeFabrica, sin procesar)
 * GET /api/demo/v1/factory/ledger     eventos del ultimo run, paginados (offset, limit <= 500)
 * GET /api/demo/v1/factory/metricas   metricas del ultimo run
 *
 * Capacidades D expuestas desde artefactos reales (nunca fabricadas):
 * GET /api/demo/v1/factory/presupuesto  limite y consumo del informe (D03)
 * GET /api/demo/v1/factory/dag          plan.json del run, con tareas paginadas (D01)
 * GET /api/demo/v1/factory/baseline     redgreen.json del run, sin salida cruda (D02)
 * GET /api/demo/v1/factory/revision     pr-draft.md del run, SHA y artefactos paginados (D05/D06)
 * GET /api/demo/v1/factory/licencias    inventario de los SBOM CycloneDX versionados (D05)
 * GET /api/demo/v1/factory/controles    controles declarados en el codigo y allowlist (D04)
 *
 * Sin superficie real (501 con codigo y accion concreta, nunca datos falsos):
 * GET/POST /api/demo/v1/factory/dag/dry-run   la API no ejecuta la CLI
 * GET/POST /api/demo/v1/factory/cancelacion   sin leases persistidos ni permisos por tarea
 *
 * No ejecuta scripts/factory: solo lee artefactos bajo directorios fijados por el servidor.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { assertAuthenticated, type Principal } from '../../platform/auth/index.js';
import { AppError, errorToResponse } from '../../platform/http/errors.js';
import {
  ACCIONES_APROBADAS,
  CONTROLES,
  DIRECTORIO_SBOM_POR_DEFECTO,
  leerInventarioLicencias,
  parseBaseline,
  parsePlan,
  parseRevision,
  presupuestoDe,
} from './artefactos.js';
import {
  DIRECTORIO_FABRICA_POR_DEFECTO,
  NOMBRE_PLAN,
  NOMBRE_PR_DRAFT,
  NOMBRE_REDGREEN,
  leerArchivoRun,
  leerInforme,
  leerPaginaLedger,
  ultimoRun,
  type RunLocal,
} from './lectura.js';

export const BASE_FABRICA = '/api/demo/v1/factory';
const ROL_ADMIN = 'ROLE_ADMIN';
const LIMITE_POR_DEFECTO = 100;
const LIMITE_MAXIMO = 500;
const MOTIVO_SIN_RUN = 'sin ejecuciones: no hay artefactos de scripts/factory en .artifacts/factory';

export interface FactoryOpciones {
  readonly principal: (request: FastifyRequest) => Principal | null;
  /** Directorio con un subdirectorio por run. Por defecto, `.artifacts/factory` de la raiz del repo. */
  readonly directorio?: string;
  /** Directorio con los SBOM CycloneDX. Por defecto, `docs/release` de la raiz del repo. */
  readonly directorioLicencias?: string;
}

export default async function factoryPlugin(app: FastifyInstance, opciones: FactoryOpciones): Promise<void> {
  const directorio = opciones.directorio ?? DIRECTORIO_FABRICA_POR_DEFECTO;
  const directorioLicencias = opciones.directorioLicencias ?? DIRECTORIO_SBOM_POR_DEFECTO;

  function exigirAdmin(request: FastifyRequest): void {
    const actual = opciones.principal(request);
    assertAuthenticated(actual);
    if (!actual.roles.includes(ROL_ADMIN)) {
      throw new AppError(403, 'PROHIBIDO', 'se requiere rol administrador');
    }
    // RBAC y tenant del producto: una sesion de administrador sin institucion no puede leer artefactos.
    if (typeof actual.tenantId !== 'string' || actual.tenantId.trim() === '') {
      throw new AppError(403, 'INSTITUCION_AUSENTE', 'se requiere tenant de la institucion');
    }
  }

  function pagina<T>(elementos: readonly T[], offset: number, limit: number): readonly T[] {
    return elementos.slice(offset, offset + limit);
  }

  function paginacion(request: FastifyRequest): { offset: number; limit: number } {
    const query = request.query as Record<string, unknown>;
    return {
      offset: enteroQuery(query['offset'], 0, 0, Number.MAX_SAFE_INTEGER, 'offset'),
      limit: enteroQuery(query['limit'], LIMITE_POR_DEFECTO, 1, LIMITE_MAXIMO, 'limit'),
    };
  }

  app.setErrorHandler((error: unknown, _request, reply: FastifyReply) => {
    const respuesta = errorToResponse(error);
    for (const [nombre, valor] of Object.entries(respuesta.headers)) {
      void reply.header(nombre, valor);
    }
    return reply.code(respuesta.statusCode).type('application/json; charset=utf-8').send(respuesta.body);
  });

  app.get(`${BASE_FABRICA}/estado`, async (request) => {
    exigirAdmin(request);
    const run = await ultimoRun(directorio);
    if (run === null) return sinEvidencia();
    const informe = await leerInforme(run);
    if (!informe.ok) {
      return { disponible: false, run_id: run.runId, motivo: informe.motivo, informe: null };
    }
    return { disponible: true, run_id: run.runId, motivo: null, informe: informe.informe };
  });

  app.get(`${BASE_FABRICA}/metricas`, async (request) => {
    exigirAdmin(request);
    const run = await ultimoRun(directorio);
    if (run === null) return sinEvidencia();
    const informe = await leerInforme(run);
    if (!informe.ok) {
      return { disponible: false, run_id: run.runId, motivo: informe.motivo, metricas: null };
    }
    return {
      disponible: true,
      run_id: run.runId,
      motivo: null,
      source: informe.informe['source'],
      metricas: informe.informe['metrics'],
    };
  });

  app.get(`${BASE_FABRICA}/ledger`, async (request) => {
    exigirAdmin(request);
    const { offset, limit } = paginacion(request);
    const run: RunLocal | null = await ultimoRun(directorio);
    if (run === null) return { ...sinEvidencia(), total: 0, invalidas: 0, offset, limit, eventos: [] };
    const paginaLedger = await leerPaginaLedger(run, offset, limit);
    if (paginaLedger === null) {
      return {
        disponible: false, run_id: run.runId, motivo: 'el run no tiene ledger.jsonl',
        total: 0, invalidas: 0, offset, limit, eventos: [],
      };
    }
    return {
      disponible: true,
      run_id: run.runId,
      motivo: null,
      total: paginaLedger.total,
      invalidas: paginaLedger.invalidas,
      offset,
      limit,
      eventos: paginaLedger.eventos,
    };
  });

  app.get(`${BASE_FABRICA}/presupuesto`, async (request) => {
    exigirAdmin(request);
    const run = await ultimoRun(directorio);
    if (run === null) return { ...sinRun(), presupuesto: null };
    const informe = await leerInforme(run);
    if (!informe.ok) return { ...sinArtefacto(run, informe.motivo), presupuesto: null };
    const presupuesto = presupuestoDe(informe.informe);
    if (!presupuesto.ok) return { ...sinArtefacto(run, presupuesto.motivo), presupuesto: null };
    return {
      disponible: true,
      run_id: run.runId,
      motivo: null,
      source: informe.informe['source'],
      origen: 'informe.json',
      presupuesto: presupuesto.dato,
    };
  });

  app.get(`${BASE_FABRICA}/dag`, async (request) => {
    exigirAdmin(request);
    const { offset, limit } = paginacion(request);
    const run = await ultimoRun(directorio);
    if (run === null) return { ...sinRun(), total: 0, offset, limit, tareas: [] };
    const archivo = await leerArchivoRun(run, NOMBRE_PLAN);
    if (!archivo.ok) return { ...sinArtefacto(run, archivo.motivo), total: 0, offset, limit, tareas: [] };
    const plano = parsePlan(archivo.texto);
    if (!plano.ok) return { ...sinArtefacto(run, plano.motivo), total: 0, offset, limit, tareas: [] };
    return {
      disponible: true,
      run_id: run.runId,
      motivo: null,
      origen: NOMBRE_PLAN,
      base_sha: plano.dato.base_sha,
      orden: plano.dato.orden,
      total: plano.dato.tareas.length,
      offset,
      limit,
      tareas: pagina(plano.dato.tareas, offset, limit),
    };
  });

  // No hay ejecucion de dry-run en el servidor: responder 501 evita fingir un resultado.
  app.route({
    method: ['GET', 'POST'],
    url: `${BASE_FABRICA}/dag/dry-run`,
    handler: async (request) => {
      exigirAdmin(request);
      throw new AppError(
        501,
        'CAPACIDAD_NO_IMPLEMENTADA',
        'La API solo lee artefactos: no ejecuta la CLI. Para el dry-run, ejecuta localmente '
          + 'scripts/dev.sh factory plan <dag.json> sin --write y guarda la salida como plan.json del run.',
      );
    },
  });

  app.get(`${BASE_FABRICA}/baseline`, async (request) => {
    exigirAdmin(request);
    const run = await ultimoRun(directorio);
    if (run === null) return { ...sinRun(), baseline: null };
    const archivo = await leerArchivoRun(run, NOMBRE_REDGREEN);
    if (!archivo.ok) return { ...sinArtefacto(run, archivo.motivo), baseline: null };
    const resultado = parseBaseline(archivo.texto);
    if (!resultado.ok) return { ...sinArtefacto(run, resultado.motivo), baseline: null };
    return {
      disponible: true,
      run_id: run.runId,
      motivo: null,
      origen: NOMBRE_REDGREEN,
      baseline: resultado.dato,
    };
  });

  // D03: leases.mts tiene cancel() puro, pero el servidor no persiste leases ni autoriza por tarea.
  app.route({
    method: ['GET', 'POST'],
    url: `${BASE_FABRICA}/cancelacion`,
    handler: async (request) => {
      exigirAdmin(request);
      throw new AppError(
        501,
        'CAPACIDAD_NO_IMPLEMENTADA',
        'La API no cancela ejecuciones: no hay tabla de leases persistida ni permisos por tarea '
          + 'en el servidor. La cancelacion existe solo como funcion pura en scripts/factory/leases.mts.',
      );
    },
  });

  app.get(`${BASE_FABRICA}/controles`, async (request) => {
    exigirAdmin(request);
    return {
      disponible: true,
      motivo: null,
      origen: 'codigo de scripts/factory',
      ejecuta_desde_api: false,
      controles: CONTROLES,
      allowlist: { acciones_aprobadas: ACCIONES_APROBADAS, origen: 'scripts/factory/allowlist.mts' },
    };
  });

  app.get(`${BASE_FABRICA}/revision`, async (request) => {
    exigirAdmin(request);
    const { offset, limit } = paginacion(request);
    const run = await ultimoRun(directorio);
    if (run === null) return { ...sinRun(), total: 0, offset, limit, artefactos: [] };
    const archivo = await leerArchivoRun(run, NOMBRE_PR_DRAFT);
    if (!archivo.ok) return { ...sinArtefacto(run, archivo.motivo), total: 0, offset, limit, artefactos: [] };
    const revision = parseRevision(archivo.texto);
    if (!revision.ok) return { ...sinArtefacto(run, revision.motivo), total: 0, offset, limit, artefactos: [] };
    return {
      disponible: true,
      run_id: run.runId,
      motivo: null,
      origen: NOMBRE_PR_DRAFT,
      revision: {
        run_id: revision.dato.run_id,
        base_sha: revision.dato.base_sha,
        head_sha: revision.dato.head_sha,
        artifact_hash: revision.dato.artifact_hash,
        revisor: revision.dato.revisor,
        decision: revision.dato.decision,
        hallazgos: revision.dato.hallazgos,
        aprobada_para_este_sha: revision.dato.aprobada,
      },
      total: revision.dato.artefactos.length,
      offset,
      limit,
      artefactos: pagina(revision.dato.artefactos, offset, limit),
    };
  });

  app.get(`${BASE_FABRICA}/licencias`, async (request) => {
    exigirAdmin(request);
    const { offset, limit } = paginacion(request);
    const inventario = await leerInventarioLicencias(directorioLicencias);
    if (!inventario.ok) {
      return {
        disponible: false, motivo: inventario.motivo, origen: 'docs/release/sbom-*.json',
        total: 0, offset, limit, filas: [], componentes_sin_licencia: 0, licencias_prohibidas: 0,
      };
    }
    return {
      disponible: true,
      motivo: null,
      origen: 'docs/release/sbom-*.json',
      sboms: inventario.dato.sboms,
      total: inventario.dato.total,
      offset,
      limit,
      filas: pagina(inventario.dato.filas, offset, limit),
      componentes_sin_licencia: inventario.dato.componentes_sin_licencia,
      licencias_prohibidas: inventario.dato.licencias_prohibidas,
    };
  });
}

function sinEvidencia() {
  return {
    disponible: false,
    run_id: null,
    motivo: MOTIVO_SIN_RUN,
    informe: null,
  };
}

function sinRun() {
  return { disponible: false, run_id: null, motivo: MOTIVO_SIN_RUN };
}

function sinArtefacto(run: RunLocal, motivo: string) {
  return { disponible: false, run_id: run.runId, motivo };
}

/** Entero de query estricto: solo digitos, dentro de [minimo, maximo]. Ausente: por defecto. */
function enteroQuery(valor: unknown, porDefecto: number, minimo: number, maximo: number, nombre: string): number {
  if (valor === undefined) return porDefecto;
  if (typeof valor !== 'string' || !/^\d{1,9}$/.test(valor)) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', `${nombre} debe ser un entero`);
  }
  const numero = Number(valor);
  if (numero < minimo || numero > maximo) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', `${nombre} fuera de rango`);
  }
  return numero;
}
