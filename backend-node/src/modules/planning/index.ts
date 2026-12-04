/**
 * Plugin Fastify del modulo planning. Rutas bajo /api/demo/v1/planning (nunca /rest).
 * Registro: `app.register(planningPlugin, { pool, resolvePrincipal })`.
 * - Tenant: siempre de la sesion (tenantDe). Ningun parametro del cliente lo define.
 * - Roles: requerirRol (401 sin sesion, 403 rol insuficiente).
 * - Versionado: GET devuelve ETag "<revision>"; PATCH/POST de transicion exigen If-Match
 *   (428 si falta, 400 si mal formado, 412 si la revision cambio: ConflictoRevision).
 * - Errores: application/problem+json (RFC 9457) con codigo estable; sin stack ni entradas.
 */
import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { PrincipalAcceso, Rol } from '../../platform/auth/principal.js';
import { requerirRol } from '../../platform/auth/rbac.js';
import { tenantDe } from '../../platform/auth/tenant.js';
import type { ConnectablePool } from '../../platform/db/pool.js';
import { AppError, errorToResponse, toProblemDetail } from '../../platform/http/errors.js';
import {
  ConflictoRevision,
  cambiarEstadoDefinicion,
  cambiarEstadoInforme,
  crearDefinicion,
  crearFuente,
  crearInforme,
  listarFuentes,
  obtenerInforme,
  registrarMedicion,
} from './repositorio.js';
import { revisarYAprobar } from './review/servicio.js';

export const BASE_PLANNING = '/api/demo/v1/planning';

export interface PlanningOpciones {
  readonly pool: ConnectablePool;
  /** Sesion de acceso del request, o undefined si no hay sesion vigente. */
  readonly resolvePrincipal: (request: FastifyRequest) => PrincipalAcceso | undefined;
}

const ROLES_GESTION: readonly Rol[] = ['ADMIN', 'ANALISTA'];
const ROLES_REVISION: readonly Rol[] = ['ADMIN', 'ANALISTA'];

const FUENTE_KIND = ['CSV', 'EXPORT', 'API'] as const;
const ESTADO_DEFINICION = ['DRAFT', 'ACTIVE', 'RETIRED'] as const;
const ESTADO_INFORME_EDITABLE = ['DRAFT', 'IN_REVIEW'] as const;
const ACTOR_ROL = ['SOURCE_STEWARD', 'AUTHOR', 'REVIEWER', 'VIEWER', 'TENANT_ADMIN'] as const;
const MODO = ['MANUAL', 'ASSISTED'] as const;

type Cuerpo = Record<string, unknown>;

function invalido(campo: string): AppError {
  return new AppError(400, 'SOLICITUD_INVALIDA', `Campo invalido: ${campo}`);
}

function cuerpoDe(request: FastifyRequest): Cuerpo {
  const b = request.body;
  if (typeof b !== 'object' || b === null || Array.isArray(b)) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', 'Cuerpo JSON invalido');
  }
  return b as Cuerpo;
}

function texto(c: Cuerpo, campo: string, max: number): string {
  const v = c[campo];
  if (typeof v !== 'string' || v.trim() === '' || v.length > max) throw invalido(campo);
  return v;
}

function textoOpcional(c: Cuerpo, campo: string, max: number): string | null {
  const v = c[campo];
  if (v === undefined || v === null) return null;
  return texto(c, campo, max);
}

function enumDe<T extends string>(c: Cuerpo, campo: string, valores: readonly T[]): T {
  const v = c[campo];
  if (typeof v !== 'string' || !(valores as readonly string[]).includes(v)) throw invalido(campo);
  return v as T;
}

function entero(c: Cuerpo, campo: string, min: number, max: number): number {
  const v = c[campo];
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > max) throw invalido(campo);
  return v;
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const MINUTOS = /^\d{1,7}(\.\d{1,2})?$/;

function minutos(c: Cuerpo, campo: string): string {
  const v = texto(c, campo, 16);
  if (!MINUTOS.test(v)) throw invalido(campo);
  return v;
}

/** Lee If-Match ("<n>" o W/"<n>") como revision esperada. */
function revisionEsperada(request: FastifyRequest): number {
  const cabecera = request.headers['if-match'];
  if (cabecera === undefined) {
    throw new AppError(428, 'PRECONDICION_REQUERIDA', 'Falta la cabecera If-Match');
  }
  if (typeof cabecera !== 'string') throw new AppError(400, 'SOLICITUD_INVALIDA', 'If-Match invalido');
  const digitos = /^(?:W\/)?"(\d+)"$/.exec(cabecera.trim())?.[1];
  const n = digitos === undefined ? NaN : Number(digitos);
  if (!Number.isSafeInteger(n)) throw new AppError(400, 'SOLICITUD_INVALIDA', 'If-Match invalido');
  return n;
}

function etag(reply: FastifyReply, revision: number): FastifyReply {
  return reply.header('etag', `"${revision}"`);
}

const planningPlugin: FastifyPluginAsync<PlanningOpciones> = async (app: FastifyInstance, opciones) => {
  const { pool } = opciones;

  // Encapsulado: solo afecta a las rutas de este plugin.
  app.setErrorHandler((error: unknown, request, reply) => {
    if (error instanceof ConflictoRevision) {
      return reply
        .code(412)
        .type('application/problem+json')
        .send(toProblemDetail(412, 'PRECONDICION_FALLIDA', 'La revision del recurso cambio; vuelva a leerlo.'));
    }
    const r = errorToResponse(error);
    if (r.statusCode >= 500) {
      request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
    }
    return reply
      .code(r.statusCode)
      .headers(r.headers)
      .type('application/problem+json')
      .send(toProblemDetail(r.statusCode, r.body !== undefined && 'codigo' in r.body ? r.body.codigo ?? 'SIN_CUERPO' : 'SIN_CUERPO',r.body !== undefined && 'mensaje' in r.body ? r.body.mensaje : ''));
  });

  function principal(request: FastifyRequest, roles: readonly Rol[]): { tenantId: string; sesion: PrincipalAcceso } {
    const sesion = requerirRol(opciones.resolvePrincipal(request), roles);
    return { tenantId: String(tenantDe(sesion)), sesion };
  }

  app.post(`${BASE_PLANNING}/fuentes`, async (request, reply) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const c = cuerpoDe(request);
    const fuente = await crearFuente(pool, randomUUID(), {
      tenantId,
      code: texto(c, 'code', 64),
      kind: enumDe(c, 'kind', FUENTE_KIND),
      description: texto(c, 'description', 500),
      staleAfterDays: entero(c, 'staleAfterDays', 1, 3650),
    });
    return reply.code(201).send(fuente);
  });

  app.get(`${BASE_PLANNING}/fuentes`, async (request) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    return listarFuentes(pool, tenantId);
  });

  app.post(`${BASE_PLANNING}/definiciones`, async (request, reply) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const c = cuerpoDe(request);
    const dueDate = textoOpcional(c, 'dueDate', 10);
    if (dueDate !== null && !FECHA.test(dueDate)) throw invalido('dueDate');
    const definicion = await crearDefinicion(pool, randomUUID(), {
      tenantId,
      code: texto(c, 'code', 64),
      name: texto(c, 'name', 200),
      description: texto(c, 'description', 1000),
      sourceId: texto(c, 'sourceId', 64),
      lineage: texto(c, 'lineage', 1000),
      targetValue: textoOpcional(c, 'targetValue', 32),
      targetUnit: textoOpcional(c, 'targetUnit', 32),
      dueDate,
      ownerRole: textoOpcional(c, 'ownerRole', 64),
    });
    return etag(reply.code(201), definicion.revision).send(definicion);
  });

  app.patch(`${BASE_PLANNING}/definiciones/:id/estado`, async (request, reply) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const { id } = request.params as { id: string };
    const esperada = revisionEsperada(request);
    const c = cuerpoDe(request);
    const definicion = await cambiarEstadoDefinicion(
      pool,
      tenantId,
      id,
      esperada,
      enumDe(c, 'estado', ESTADO_DEFINICION),
    );
    return etag(reply, definicion.revision).send(definicion);
  });

  app.post(`${BASE_PLANNING}/informes`, async (request, reply) => {
    const { tenantId, sesion } = principal(request, ROLES_GESTION);
    const c = cuerpoDe(request);
    const informe = await crearInforme(pool, randomUUID(), {
      tenantId,
      code: texto(c, 'code', 64),
      title: texto(c, 'title', 200),
      authorId: String(sesion.id),
      metricId: textoOpcional(c, 'metricId', 64),
    });
    return etag(reply.code(201), informe.revision).send(informe);
  });

  app.get(`${BASE_PLANNING}/informes/:id`, async (request, reply) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const { id } = request.params as { id: string };
    const informe = await obtenerInforme(pool, tenantId, id);
    if (informe === undefined) throw new AppError(404, 'NO_ENCONTRADO', 'Recurso no encontrado');
    return etag(reply, informe.revision).send(informe);
  });

  app.patch(`${BASE_PLANNING}/informes/:id/estado`, async (request, reply) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const { id } = request.params as { id: string };
    const esperada = revisionEsperada(request);
    const c = cuerpoDe(request);
    const informe = await cambiarEstadoInforme(
      pool,
      tenantId,
      id,
      esperada,
      enumDe(c, 'estado', ESTADO_INFORME_EDITABLE),
      textoOpcional(c, 'bodyHash', 128),
    );
    return etag(reply, informe.revision).send(informe);
  });

  // Aprobacion: el revisor se toma de la sesion; el autor se lee de la base. B03: autor != revisor.
  app.post(`${BASE_PLANNING}/informes/:id/aprobacion`, async (request, reply) => {
    const { tenantId, sesion } = principal(request, ROLES_REVISION);
    const { id } = request.params as { id: string };
    const esperada = revisionEsperada(request);
    const c = cuerpoDe(request);
    const informe = await obtenerInforme(pool, tenantId, id);
    if (informe === undefined) throw new AppError(404, 'NO_ENCONTRADO', 'Recurso no encontrado');
    const aprobado = await revisarYAprobar(pool, randomUUID(), {
      informeId: id,
      tenantId,
      autorId: informe.author_id,
      revisorId: String(sesion.id),
      revisionEsperada: esperada,
      comment: textoOpcional(c, 'comentario', 1000),
    });
    return etag(reply, aprobado.revision).send(aprobado);
  });

  app.post(`${BASE_PLANNING}/mediciones`, async (request, reply) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const c = cuerpoDe(request);
    const medicion = await registrarMedicion(pool, randomUUID(), {
      tenantId,
      processCode: texto(c, 'processCode', 64),
      actorRole: enumDe(c, 'actorRole', ACTOR_ROL),
      mode: enumDe(c, 'mode', MODO),
      baselineMinutes: minutos(c, 'baselineMinutes'),
      actualMinutes: minutos(c, 'actualMinutes'),
      reworkMinutes: minutos(c, 'reworkMinutes'),
    });
    return reply.code(201).send(medicion);
  });
};

export default planningPlugin;
