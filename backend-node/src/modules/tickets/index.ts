/**
 * Plugin Fastify del modulo tickets (port de TicketPipelineController.java, AI01).
 * Rutas bajo /api/demo/v1/tickets/runs con los mismos verbos y codigos que el baseline Java.
 *
 * Registro: `app.register(ticketsPlugin, { pool, resolveSesion })`. El plugin no es fastify-plugin:
 * su setErrorHandler queda encapsulado en estas rutas. No toca main.ts.
 *
 * Autenticacion: toda ruta exige sesion (401 NO_AUTENTICADO). Solo la decision exige
 * ROLE_MAINTAINER (403), igual que el controlador Java.
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { assertAuthenticated, type Principal } from '../../platform/auth/index.js';
import { AppError, cuerpoSpringDefault, errorToResponse } from '../../platform/http/errors.js';
import type { PoolSql } from './repositorio.js';
import { UnidadTrabajoTicketsPg } from './repositorio.js';
import { ServicioTickets } from './servicio.js';
import { validarDecision, validarEstadoEsperado, validarId, validarTicket } from './dtos.js';

export const BASE_TICKETS = '/api/demo/v1/tickets/runs';
export const ROL_MANTENEDOR = 'ROLE_MAINTAINER';

export interface TicketsOpciones {
  readonly pool: PoolSql;
  /** Principal de la sesion, o undefined si no hay sesion. */
  readonly resolveSesion: (request: FastifyRequest) => Principal | undefined;
  /** Servicio alternativo (tests). Por defecto, el servicio sobre PostgreSQL. */
  readonly servicio?: ServicioTickets;
}

const ticketsPlugin: FastifyPluginAsync<TicketsOpciones> = async (app: FastifyInstance, opciones) => {
  const servicio = opciones.servicio ?? new ServicioTickets(new UnidadTrabajoTicketsPg(opciones.pool));

  app.setErrorHandler((error: unknown, request, reply) => {
    const ruta = request.url.split('?')[0] ?? request.url;
    if (error instanceof AppError) {
      return enviarError(reply, error, ruta);
    }
    const estado = estadoDeFastify(error);
    if (estado !== undefined && estado >= 400 && estado < 500) {
      return enviarError(reply, new AppError(400, 'SOLICITUD_INVALIDA', 'Solicitud invalida'), ruta);
    }
    request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
    return enviarError(reply, undefined, ruta);
  });

  function principal(request: FastifyRequest): Principal {
    const sesion = opciones.resolveSesion(request);
    assertAuthenticated(sesion);
    return sesion;
  }

  app.post(BASE_TICKETS, async (request, reply) => {
    principal(request);
    const solicitud = validarTicket(request.body);
    const resultado = await servicio.crear(solicitud);
    return reply.code(resultado.created ? 201 : 200).send(resultado.view);
  });

  app.get(`${BASE_TICKETS}/:id`, async (request) => {
    principal(request);
    const id = validarId(paramo(request, 'id'));
    return servicio.ver(id);
  });

  app.post(`${BASE_TICKETS}/:id/stages/next`, async (request) => {
    principal(request);
    const id = validarId(paramo(request, 'id'));
    const q = request.query as Record<string, unknown>;
    const esperado = validarEstadoEsperado(q['expectedStatus']);
    return esperado === undefined ? servicio.avanzar(id) : servicio.avanzar(id, esperado);
  });

  app.post(`${BASE_TICKETS}/:id/stages/run`, async (request) => {
    principal(request);
    const id = validarId(paramo(request, 'id'));
    return servicio.ejecutarHastaRevision(id);
  });

  app.post(`${BASE_TICKETS}/:id/decision`, async (request) => {
    const sesion = principal(request);
    // Java vincula el id y el cuerpo (400) antes de ejecutar el metodo que chequea el rol (403).
    const id = validarId(paramo(request, 'id'));
    const cuerpo = validarDecision(request.body);
    if (!sesion.roles.includes(ROL_MANTENEDOR)) {
      throw new AppError(403, 'PROHIBIDO', 'requiere rol de mantenedor');
    }
    return servicio.decidir(id, cuerpo.decision, sesion.subject, cuerpo.note);
  });
};

export default ticketsPlugin;

// ---- utilidades ----

function paramo(request: FastifyRequest, nombre: string): string {
  const params = request.params as Record<string, string | undefined>;
  const valor = params[nombre];
  if (valor === undefined) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', 'Solicitud invalida');
  }
  return valor;
}

function estadoDeFastify(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const estado = (error as { statusCode?: unknown }).statusCode;
    return typeof estado === 'number' ? estado : undefined;
  }
  return undefined;
}

function enviarError(reply: FastifyReply, error: unknown, ruta: string): FastifyReply {
  // Spring Boot (BasicErrorController) responde 400 con timestamp, status, error y path.
  if (error instanceof AppError && error.statusCode === 400 && error.codigo === 'SOLICITUD_INVALIDA') {
    return reply.code(400).send(cuerpoSpringDefault(400, ruta));
  }
  const respuesta = errorToResponse(error);
  return reply.code(respuesta.statusCode).headers(respuesta.headers).send(respuesta.body);
}
