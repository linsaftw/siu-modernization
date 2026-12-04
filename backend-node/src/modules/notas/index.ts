/**
 * Plugin Fastify del modulo notas (port de NotasController.java + NotasExceptionHandler.java).
 * Rutas bajo /api/demo/v1/notas, mismos verbos, status y cuerpos que el baseline Java
 * (routes.tsv ids 9-19). Errores como ProblemDetail (application/problem+json, campo codigo).
 *
 * Registro: `app.register(notasPlugin, { pool, resolveSesion })`. El plugin NO es
 * fastify-plugin: su setErrorHandler queda encapsulado en estas rutas.
 *
 * Orden de chequeos por ruta, igual que Java: 1) validacion del cuerpo (VALIDACION /
 * SOLICITUD_INVALIDA), 2) parametros de query (DECIMAL_INVALIDO), 3) actor (401/403 de sesion),
 * 4) rol y reglas del servicio.
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { ConnectablePool } from '../../platform/db/pool.js';
import {
  NotasError, CONTENT_TYPE_PROBLEM, errorDuplicadoConcurrente, errorSolicitudInvalida, problemaDe, problemaInterno,
} from './errores.js';
import { actorDesde, type NotasActor, type SesionNotas } from './actor.js';
import {
  leerNota, uuidDeRuta, validarActa, validarCorreccion, validarEscala, validarMotivo,
} from './dtos.js';
import { ServicioNotas } from './servicio.js';
import { WWW_AUTHENTICATE_ORACULO } from '../../platform/http/cabeceras.js';

export const BASE_NOTAS = '/api/demo/v1/notas';

export interface NotasOpciones {
  readonly pool: ConnectablePool;
  /** Datos de la sesion (usuario, INSTITUCION_<x>, roles) o undefined si no hay sesion. */
  readonly resolveSesion: (request: FastifyRequest) => SesionNotas | undefined;
}

const notasPlugin: FastifyPluginAsync<NotasOpciones> = async (app: FastifyInstance, opciones) => {
  const servicio = new ServicioNotas(opciones.pool);

  app.setErrorHandler((error: unknown, request, reply) => {
    // Sin sesion el oraculo responde 401 sin cuerpo ni Content-Type (filtro de Spring Security).
    if (error instanceof NotasError && error.estado === 401 && error.codigo === 'NO_AUTENTICADO') {
      return reply.code(401).header('www-authenticate', WWW_AUTHENTICATE_ORACULO).send();
    }
    if (error instanceof NotasError) {
      return enviarProblema(reply, problemaDe(error, rutaDe(request)));
    }
    if (esViolacionDeIntegridad(error)) {
      return enviarProblema(reply, problemaDe(errorDuplicadoConcurrente(), rutaDe(request)));
    }
    const estado = estadoDeFastify(error);
    if (estado !== undefined && estado >= 400 && estado < 500) {
      return enviarProblema(reply, problemaDe(errorSolicitudInvalida(), rutaDe(request)));
    }
    request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
    return enviarProblema(reply, problemaInterno(rutaDe(request)));
  });

  function actor(request: FastifyRequest): NotasActor {
    return actorDesde(opciones.resolveSesion(request));
  }

  app.post(`${BASE_NOTAS}/escalas`, async (request, reply) => {
    const autor = actor(request);
    const solicitud = validarEscala(request.body);
    const respuesta = await servicio.crearEscala(autor, solicitud);
    return reply.code(201).send(respuesta);
  });

  app.get(`${BASE_NOTAS}/escalas`, async (request) => {
    return servicio.listarEscalas(actor(request));
  });

  app.get(`${BASE_NOTAS}/comisiones/:comisionId/acta`, async (request) => {
    const params = request.params as { comisionId: string };
    const q = request.query as Record<string, unknown>;
    const periodo = textoQuery(q['periodo']);
    return servicio.actaDeComision(actor(request), params.comisionId, periodo ?? null);
  });

  app.post(`${BASE_NOTAS}/actas`, async (request, reply) => {
    const solicitud = validarActa(request.body);
    const respuesta = await servicio.crearActa(actor(request), solicitud);
    return reply.code(201).send(respuesta);
  });

  app.get(`${BASE_NOTAS}/actas/:actaId`, async (request) => {
    const actaId = uuidDeRuta(paramo(request, 'actaId'));
    return servicio.verActa(actor(request), actaId);
  });

  app.put(`${BASE_NOTAS}/actas/:actaId/calificaciones/:inscripcionId`, async (request) => {
    const actaId = uuidDeRuta(paramo(request, 'actaId'));
    const inscripcionId = paramo(request, 'inscripcionId');
    if (request.body === undefined) {
      throw errorSolicitudInvalida();
    }
    const solicitud = leerNota(request.body);
    return servicio.cargarNota(actor(request), actaId, inscripcionId, solicitud);
  });

  app.post(`${BASE_NOTAS}/actas/:actaId/cierre`, async (request) => {
    const actaId = uuidDeRuta(paramo(request, 'actaId'));
    return servicio.cerrarActa(actor(request), actaId);
  });

  app.post(`${BASE_NOTAS}/actas/:actaId/reapertura`, async (request) => {
    const actaId = uuidDeRuta(paramo(request, 'actaId'));
    const solicitud = validarMotivo(request.body);
    return servicio.reabrirActa(actor(request), actaId, solicitud.motivo);
  });

  app.post(`${BASE_NOTAS}/actas/:actaId/calificaciones/:inscripcionId/correcciones`, async (request) => {
    const actaId = uuidDeRuta(paramo(request, 'actaId'));
    const inscripcionId = paramo(request, 'inscripcionId');
    const solicitud = validarCorreccion(request.body);
    return servicio.corregirNota(actor(request), actaId, inscripcionId, solicitud);
  });

  app.get(`${BASE_NOTAS}/actas/:actaId/historial`, async (request) => {
    const actaId = uuidDeRuta(paramo(request, 'actaId'));
    return servicio.verHistorial(actor(request), actaId);
  });

  app.get(`${BASE_NOTAS}/actas/:actaId/exportacion`, async (request, reply) => {
    // Java negocia Accept antes de validar parametros: Accept sin text/csv ni */* responde 406 JSON plano.
    if (!aceptaCsv(request.headers.accept)) {
      return reply.code(406).header('content-type', 'application/json').send(Buffer.from(JSON.stringify({
        timestamp: new Date().toISOString(),
        status: 406,
        error: 'Not Acceptable',
        path: request.url.split('?')[0],
      })));
    }
    const actaId = uuidDeRuta(paramo(request, 'actaId'));
    const q = request.query as Record<string, unknown>;
    const decimal = textoQuery(q['decimal']) ?? 'coma';
    if (decimal !== 'coma' && decimal !== 'punto') {
      throw new NotasError(400, 'DECIMAL_INVALIDO', 'Use decimal=coma o decimal=punto.');
    }
    const csv = await servicio.exportarCsv(actor(request), actaId, decimal === 'coma');
    void reply.header('content-disposition', `attachment; filename="acta-${actaId}.csv"`);
    return reply.code(200).type('text/csv;charset=UTF-8').send(csv);
  });
};

export default notasPlugin;

// ---- utilidades ----

// Negociacion de Accept para la exportacion CSV: ausente, comodin total, text/* o text/csv.
function aceptaCsv(accept: string | undefined): boolean {
  if (accept === undefined || accept.trim() === '') return true;
  return accept.split(',').some((rango) => {
    const tipo = rango.split(';')[0]?.trim().toLowerCase();
    return tipo === '*/*' || tipo === 'text/*' || tipo === 'text/csv';
  });
}

function paramo(request: FastifyRequest, nombre: string): string {
  const params = request.params as Record<string, string | undefined>;
  const valor = params[nombre];
  if (valor === undefined) {
    throw errorSolicitudInvalida();
  }
  return valor;
}

/** Query repetida: Spring une los valores con coma en un String. */
function textoQuery(v: unknown): string | undefined {
  if (v === undefined) {
    return undefined;
  }
  if (Array.isArray(v)) {
    return v.map(String).join(',');
  }
  return typeof v === 'string' ? v : undefined;
}

function estadoDeFastify(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const estado = (error as { statusCode?: unknown }).statusCode;
    return typeof estado === 'number' ? estado : undefined;
  }
  return undefined;
}

/** SQLSTATE clase 23 (integridad): Spring lo traduce a DataIntegrityViolationException -> 409. */
function esViolacionDeIntegridad(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  const codigo = (error as { code?: unknown }).code;
  return typeof codigo === 'string' && codigo.startsWith('23');
}

/** Path de la solicitud sin query string: valor de `instance` en ProblemDetail (como Spring). */
function rutaDe(request: FastifyRequest): string {
  return request.url.split('?')[0] ?? request.url;
}

function enviarProblema(reply: FastifyReply, cuerpo: ReturnType<typeof problemaDe>): FastifyReply {
  return reply.code(cuerpo.status).type(CONTENT_TYPE_PROBLEM).send(cuerpo);
}
