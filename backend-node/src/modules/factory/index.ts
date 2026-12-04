/**
 * Plugin Fastify de solo lectura para el panel de la fabrica (rol administrador).
 *
 * GET /api/demo/v1/factory/estado   informe del ultimo run (InformeFabrica, sin procesar)
 * GET /api/demo/v1/factory/ledger   eventos del ultimo run, paginados (offset, limit <= 500)
 * GET /api/demo/v1/factory/metricas metricas del ultimo run
 *
 * No ejecuta scripts/factory: solo lee `.artifacts/factory/<run_id>/`. Sin sesion: 401. Sesion sin
 * ROLE_ADMIN: 403. Sin artefactos: 200 con `disponible: false` (no es un error del servidor).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { assertAuthenticated, type Principal } from '../../platform/auth/index.js';
import { AppError, errorToResponse } from '../../platform/http/errors.js';
import {
  DIRECTORIO_FABRICA_POR_DEFECTO, leerInforme, leerPaginaLedger, ultimoRun, type RunLocal,
} from './lectura.js';

export const BASE_FABRICA = '/api/demo/v1/factory';
const ROL_ADMIN = 'ROLE_ADMIN';
const LIMITE_POR_DEFECTO = 100;
const LIMITE_MAXIMO = 500;

export interface FactoryOpciones {
  readonly principal: (request: FastifyRequest) => Principal | null;
  /** Directorio con un subdirectorio por run. Por defecto, `.artifacts/factory` de la raiz del repo. */
  readonly directorio?: string;
}

export default async function factoryPlugin(app: FastifyInstance, opciones: FactoryOpciones): Promise<void> {
  const directorio = opciones.directorio ?? DIRECTORIO_FABRICA_POR_DEFECTO;

  function exigirAdmin(request: FastifyRequest): void {
    const actual = opciones.principal(request);
    assertAuthenticated(actual);
    if (!actual.roles.includes(ROL_ADMIN)) {
      throw new AppError(403, 'PROHIBIDO', 'se requiere rol administrador');
    }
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
    const query = request.query as Record<string, unknown>;
    const offset = enteroQuery(query['offset'], 0, 0, Number.MAX_SAFE_INTEGER, 'offset');
    const limit = enteroQuery(query['limit'], LIMITE_POR_DEFECTO, 1, LIMITE_MAXIMO, 'limit');
    const run: RunLocal | null = await ultimoRun(directorio);
    if (run === null) return { ...sinEvidencia(), total: 0, invalidas: 0, offset, limit, eventos: [] };
    const pagina = await leerPaginaLedger(run, offset, limit);
    if (pagina === null) {
      return {
        disponible: false, run_id: run.runId, motivo: 'el run no tiene ledger.jsonl',
        total: 0, invalidas: 0, offset, limit, eventos: [],
      };
    }
    return {
      disponible: true,
      run_id: run.runId,
      motivo: null,
      total: pagina.total,
      invalidas: pagina.invalidas,
      offset,
      limit,
      eventos: pagina.eventos,
    };
  });
}

function sinEvidencia() {
  return {
    disponible: false,
    run_id: null,
    motivo: 'sin ejecuciones: no hay artefactos de scripts/factory en .artifacts/factory',
    informe: null,
  };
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
