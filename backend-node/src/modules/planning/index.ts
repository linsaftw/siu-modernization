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
import { hashEntrada } from './calculo/retencion.js';
import { importarCohorte, MAX_BYTES_IMPORT } from './csv/importarCohorte.js';
import { exportarCsv } from './csv/exportarCsv.js';
import { esObsoleto, fechaValida, vistaRetencion } from './csv/cohorteVista.js';
import {
  fuenteCohorte,
  guardarSnapshot,
  historiaSnapshots,
  obtenerSnapshot,
  snapshotAsOf,
} from './repositorio_cohorte.js';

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

  // B01: preview del CSV de cohorte. Valida y calcula en memoria; no persiste nada.
  app.post(`${BASE_PLANNING}/cohortes/preview`, async (request) => {
    principal(request, ROLES_GESTION);
    const c = cuerpoDe(request);
    const r = importarCohorte(texto(c, 'csv', MAX_BYTES_IMPORT));
    return {
      ok: r.ok,
      filasValidas: r.filas.length,
      duplicadosIdenticos: r.duplicadosIdenticos,
      errores: r.errores,
      hash: r.ok ? hashEntrada(r.filas) : null,
      resultado: r.ok ? vistaRetencion(r.filas) : null,
    };
  });

  // B01/B05: importa cohorte validada como snapshot con fecha de corte y hash. Rechaza si hay errores.
  app.post(`${BASE_PLANNING}/cohortes/importar`, async (request, reply) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const c = cuerpoDe(request);
    const sourceId = texto(c, 'sourceId', 64);
    const asOf = texto(c, 'asOf', 10);
    if (!fechaValida(asOf)) throw invalido('asOf');
    const r = importarCohorte(texto(c, 'csv', MAX_BYTES_IMPORT));
    if (!r.ok) {
      return reply.code(422).type('application/problem+json').send({
        type: 'about:blank',
        title: 'IMPORT_RECHAZADO',
        status: 422,
        detail: 'El CSV contiene filas o cabeceras invalidas; no se guardo nada.',
        errores: r.errores,
      });
    }
    const hash = hashEntrada(r.filas);
    const guardado = await guardarSnapshot(pool, randomUUID(), { tenantId, sourceId, asOf, filas: r.filas, hash });
    if (guardado === undefined) throw new AppError(404, 'NO_ENCONTRADO', 'Recurso no encontrado');
    return reply.code(201).send({
      id: guardado.id,
      sourceId,
      asOf: guardado.as_of_date,
      rowCount: guardado.row_count,
      hash,
      duplicadosIdenticos: r.duplicadosIdenticos,
      resultado: vistaRetencion(r.filas),
    });
  });

  // B03: historia de snapshots de una fuente, filtrable por rango de fecha de corte.
  app.get(`${BASE_PLANNING}/cohortes/:sourceId/historia`, async (request) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const { sourceId } = request.params as { sourceId: string };
    const q = request.query as Record<string, string | undefined>;
    const desde = q['desde'] ?? null;
    const hasta = q['hasta'] ?? null;
    if (desde !== null && !fechaValida(desde)) throw invalido('desde');
    if (hasta !== null && !fechaValida(hasta)) throw invalido('hasta');
    if ((await fuenteCohorte(pool, tenantId, sourceId)) === undefined) {
      throw new AppError(404, 'NO_ENCONTRADO', 'Recurso no encontrado');
    }
    return historiaSnapshots(pool, tenantId, sourceId, desde, hasta);
  });

  // B03: tablero as-of. Devuelve el snapshot vigente al corte, marca obsoleto y retencion publicable.
  app.get(`${BASE_PLANNING}/cohortes/:sourceId/corte`, async (request) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const { sourceId } = request.params as { sourceId: string };
    const asOf = (request.query as Record<string, string | undefined>)['asOf'];
    if (asOf === undefined || !fechaValida(asOf)) throw invalido('asOf');
    const fuente = await fuenteCohorte(pool, tenantId, sourceId);
    if (fuente === undefined) throw new AppError(404, 'NO_ENCONTRADO', 'Recurso no encontrado');
    const snap = await snapshotAsOf(pool, tenantId, sourceId, asOf);
    if (snap === undefined) throw new AppError(404, 'SIN_CORTE', 'No hay snapshot vigente a esa fecha');
    return {
      fuente: fuente.code,
      asOf,
      snapshot: { id: snap.id, asOf: snap.as_of_date, hash: snap.input_hash, rowCount: snap.row_count },
      obsoleto: esObsoleto(asOf, snap.as_of_date, fuente.stale_after_days),
      resultado: vistaRetencion(snap.payload),
    };
  });

  // B03: export CSV del corte (agregados, sin student_id). Celdas neutralizadas contra CSV injection.
  app.get(`${BASE_PLANNING}/cohortes/:sourceId/corte/export.csv`, async (request, reply) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const { sourceId } = request.params as { sourceId: string };
    const asOf = (request.query as Record<string, string | undefined>)['asOf'];
    if (asOf === undefined || !fechaValida(asOf)) throw invalido('asOf');
    const fuente = await fuenteCohorte(pool, tenantId, sourceId);
    if (fuente === undefined) throw new AppError(404, 'NO_ENCONTRADO', 'Recurso no encontrado');
    const snap = await snapshotAsOf(pool, tenantId, sourceId, asOf);
    if (snap === undefined) throw new AppError(404, 'SIN_CORTE', 'No hay snapshot vigente a esa fecha');
    const v = vistaRetencion(snap.payload);
    const csv = exportarCsv(
      ['fuente', 'as_of', 'snapshot_as_of', 'estado', 'elegibles', 'continuan', 'desconocidos', 'porcentaje', 'obsoleto', 'hash'],
      [[
        fuente.code,
        asOf,
        snap.as_of_date,
        v.estado,
        v.elegibles,
        v.continuan,
        v.desconocidos,
        v.porcentaje ?? (v.supresion === 'K_MINIMO' ? 'SUPRIMIDO' : ''),
        esObsoleto(asOf, snap.as_of_date, fuente.stale_after_days) ? 'SI' : 'NO',
        snap.input_hash,
      ]],
    );
    return reply.type('text/csv; charset=utf-8').send(csv);
  });

  // B05: reinicio. Reconstruye el calculo desde las filas persistidas y compara el hash con el guardado.
  app.post(`${BASE_PLANNING}/cohortes/snapshots/:id/reinicio`, async (request) => {
    const { tenantId } = principal(request, ROLES_GESTION);
    const { id } = request.params as { id: string };
    const snap = await obtenerSnapshot(pool, tenantId, id);
    if (snap === undefined) throw new AppError(404, 'NO_ENCONTRADO', 'Recurso no encontrado');
    const hash = hashEntrada(snap.payload);
    if (hash !== snap.input_hash) {
      throw new AppError(409, 'HASH_DIVERGENTE', 'El hash recalculado no coincide con el guardado');
    }
    return { id: snap.id, hash, reproducible: true, resultado: vistaRetencion(snap.payload) };
  });
};

export default planningPlugin;
