/**
 * Rutas B06 de escenarios bajo /api/demo/v1/planning/escenarios (nunca /rest).
 * Roles: ADMIN y ANALISTA. Tenant siempre de la sesion (tenantDe), nunca del cuerpo.
 * Errores: application/problem+json con codigo estable.
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { PrincipalAcceso, Rol } from '../../../platform/auth/principal.js';
import { requerirRol } from '../../../platform/auth/rbac.js';
import { tenantDe } from '../../../platform/auth/tenant.js';
import type { ConnectablePool } from '../../../platform/db/pool.js';
import { AppError, toProblemDetail } from '../../../platform/http/errors.js';
import {
  crearEscenario,
  registrarPoblacion,
  registrarSupuesto,
  resultadoEscenario,
  validarCodigo,
  validarId,
  validarPersonaRef,
  validarTasa,
} from './servicio.js';

export const BASE_ESCENARIOS = '/api/demo/v1/planning/escenarios';

export interface EscenariosOpciones {
  readonly pool: ConnectablePool;
  readonly resolvePrincipal: (request: FastifyRequest) => PrincipalAcceso | undefined;
}

const ROLES: readonly Rol[] = ['ADMIN', 'ANALISTA'];

type Cuerpo = Record<string, unknown>;

function cuerpoDe(request: FastifyRequest): Cuerpo {
  const b = request.body;
  if (typeof b !== 'object' || b === null || Array.isArray(b)) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', 'Cuerpo JSON invalido');
  }
  return b as Cuerpo;
}

function texto(c: Cuerpo, campo: string, max: number): string {
  const v = c[campo];
  if (typeof v !== 'string' || v.trim() === '' || v.length > max) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', `Campo invalido: ${campo}`);
  }
  return v;
}

const escenariosPlugin: FastifyPluginAsync<EscenariosOpciones> = async (app: FastifyInstance, opciones) => {
  const { pool } = opciones;

  // Encapsulado: solo afecta a las rutas de este plugin.
  app.setErrorHandler((error: unknown, request, reply) => {
    if (error instanceof AppError) {
      return reply
        .code(error.statusCode)
        .type('application/problem+json')
        .send(toProblemDetail(error.statusCode, error.codigo, error.message));
    }
    request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
    return reply.code(500).type('application/problem+json').send(toProblemDetail(500, 'ERROR_INTERNO', 'Error interno'));
  });

  function principal(request: FastifyRequest): number {
    return tenantDe(requerirRol(opciones.resolvePrincipal(request), ROLES));
  }

  app.post(BASE_ESCENARIOS, async (request, reply) => {
    const institucionId = principal(request);
    const c = cuerpoDe(request);
    const creado = await crearEscenario(pool, institucionId, {
      codigo: validarCodigo(c['codigo']),
      nombre: texto(c, 'nombre', 200),
    });
    return reply.code(201).send(creado);
  });

  app.post(`${BASE_ESCENARIOS}/:id/supuestos`, async (request, reply) => {
    const institucionId = principal(request);
    const id = validarId((request.params as { id: string }).id);
    const c = cuerpoDe(request);
    const r = await registrarSupuesto(pool, institucionId, id, {
      clave: texto(c, 'clave', 64),
      valor: validarTasa(c['valor']),
      fuente: texto(c, 'fuente', 200),
      nota: texto(c, 'nota', 500),
    });
    return reply.code(r.creado ? 201 : 200).send(r);
  });

  app.post(`${BASE_ESCENARIOS}/:id/poblacion`, async (request, reply) => {
    const institucionId = principal(request);
    const id = validarId((request.params as { id: string }).id);
    const c = cuerpoDe(request);
    const personas = c['personas'];
    if (!Array.isArray(personas)) throw new AppError(400, 'SOLICITUD_INVALIDA', 'Campo invalido: personas');
    const refs = personas.map(validarPersonaRef);
    const r = await registrarPoblacion(pool, institucionId, id, texto(c, 'fuente', 64), refs);
    return reply.code(200).send(r);
  });

  app.get(`${BASE_ESCENARIOS}/:id/resultado`, async (request, reply) => {
    const institucionId = principal(request);
    const id = validarId((request.params as { id: string }).id);
    return reply.code(200).send(await resultadoEscenario(pool, institucionId, id));
  });
};

export default escenariosPlugin;
