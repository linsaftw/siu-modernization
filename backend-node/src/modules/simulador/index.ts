/**
 * Plugin Fastify del modulo simulador (port de SimuladorControlador.java + SimuladorManejadorErrores.java).
 * Rutas bajo /api/demo/v1/simulador, mismos verbos y status que el baseline Java.
 * Errores como ProblemDetail (application/problem+json).
 *
 * Registro: `app.register(simuladorPlugin, { pool, resolveSesion })`. NO es fastify-plugin:
 * su setErrorHandler queda encapsulado en estas rutas. No toca main.ts.
 *
 * Orden por ruta, como en Java: 1) sesion (401, la cadena de seguridad va antes del controlador),
 * 2) UUID de ruta, 3) validacion del cuerpo, 4) reglas del servicio.
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { ConnectablePool } from '../../platform/db/pool.js';
import {
  CONTENT_TYPE_JSON, CONTENT_TYPE_PROBLEM, SimuladorError, conflicto, cuerpoSpringDefault, noAutenticado,
  problemaDe, problemaInterno, solicitudInvalida,
} from './errores.js';
import {
  leerSolicitudAsignacion, leerSolicitudComision, leerSolicitudDocente, leerSolicitudEscenario,
  leerSolicitudRestriccion, uuidDeRuta,
} from './dtos.js';
import { SimuladorServicio } from './servicio.js';

export const BASE_SIMULADOR = '/api/demo/v1/simulador';
const BASE_ESCENARIOS = `${BASE_SIMULADOR}/escenarios`;

/** Datos minimos de la sesion (la plataforma la resuelve desde acceso). */
export interface SesionSimulador {
  readonly usuario: string;
}

export interface SimuladorOpciones {
  readonly pool: ConnectablePool;
  readonly resolveSesion: (request: FastifyRequest) => SesionSimulador | undefined;
}

const simuladorPlugin: FastifyPluginAsync<SimuladorOpciones> = async (app: FastifyInstance, opciones) => {
  const servicio = new SimuladorServicio(opciones.pool);

  app.setErrorHandler((error: unknown, request, reply) => {
    const ruta = rutaDe(request);
    if (error instanceof SimuladorError) {
      return enviarError(reply, error, ruta);
    }
    if (esViolacionDeIntegridad(error)) {
      return enviarError(reply, conflicto(), ruta);
    }
    const estado = estadoDeFastify(error);
    if (estado !== undefined && estado >= 400 && estado < 500) {
      return enviarError(reply, solicitudInvalida(), ruta);
    }
    request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
    return reply.code(500).type(CONTENT_TYPE_PROBLEM).send(problemaInterno(ruta));
  });

  function exigirSesion(request: FastifyRequest): void {
    if (opciones.resolveSesion(request) === undefined) {
      throw noAutenticado();
    }
  }

  app.post(BASE_ESCENARIOS, async (request, reply) => {
    exigirSesion(request);
    const creado = await servicio.crearEscenario(leerSolicitudEscenario(request.body));
    return reply.code(201).header('location', `${BASE_ESCENARIOS}/${creado.id}`).send(creado);
  });

  app.get(BASE_ESCENARIOS, async (request) => {
    exigirSesion(request);
    const q = request.query as Record<string, unknown>;
    return servicio.listarEscenarios(textoQuery(q['institucion']), textoQuery(q['periodo']));
  });

  app.get(`${BASE_ESCENARIOS}/:id`, async (request) => {
    exigirSesion(request);
    return servicio.detalle(uuidDeRuta(paramo(request, 'id')));
  });

  app.post(`${BASE_ESCENARIOS}/:id/docentes`, async (request, reply) => {
    exigirSesion(request);
    const id = uuidDeRuta(paramo(request, 'id'));
    const docente = await servicio.agregarDocente(id, leerSolicitudDocente(request.body));
    return reply.code(201).send(docente);
  });

  app.post(`${BASE_ESCENARIOS}/:id/comisiones`, async (request, reply) => {
    exigirSesion(request);
    const id = uuidDeRuta(paramo(request, 'id'));
    const comision = await servicio.agregarComision(id, leerSolicitudComision(request.body));
    return reply.code(201).send(comision);
  });

  app.put(`${BASE_ESCENARIOS}/:id/comisiones/:comisionId/docente`, async (request) => {
    exigirSesion(request);
    const id = uuidDeRuta(paramo(request, 'id'));
    const comisionId = uuidDeRuta(paramo(request, 'comisionId'));
    return servicio.asignarDocente(id, comisionId, leerSolicitudAsignacion(request.body));
  });

  app.post(`${BASE_ESCENARIOS}/:id/restricciones`, async (request, reply) => {
    exigirSesion(request);
    const id = uuidDeRuta(paramo(request, 'id'));
    const restriccion = await servicio.agregarRestriccion(id, leerSolicitudRestriccion(request.body));
    return reply.code(201).send(restriccion);
  });

  /** Calculo en vivo, sin persistir. */
  app.get(`${BASE_ESCENARIOS}/:id/resultado`, async (request) => {
    exigirSesion(request);
    return servicio.resultadoVivo(uuidDeRuta(paramo(request, 'id')));
  });

  /** Calculo persistido como corrida reproducible. */
  app.post(`${BASE_ESCENARIOS}/:id/corridas`, async (request, reply) => {
    exigirSesion(request);
    const corrida = await servicio.calcularYGuardar(uuidDeRuta(paramo(request, 'id')));
    return reply.code(201).send(corrida);
  });

  app.get(`${BASE_ESCENARIOS}/:id/corridas`, async (request) => {
    exigirSesion(request);
    return servicio.listarCorridas(uuidDeRuta(paramo(request, 'id')));
  });
};

export default simuladorPlugin;

// ---- utilidades ----

function paramo(request: FastifyRequest, nombre: string): string {
  const params = request.params as Record<string, string | undefined>;
  const valor = params[nombre];
  if (valor === undefined) {
    throw solicitudInvalida();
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

/** Ruta sin query string: Spring la reporta como instance (ProblemDetail) y path (error por defecto). */
function rutaDe(request: FastifyRequest): string {
  const crudo = request.url;
  const corte = crudo.indexOf('?');
  return corte >= 0 ? crudo.slice(0, corte) : crudo;
}

function enviarError(reply: FastifyReply, error: SimuladorError, ruta: string): FastifyReply {
  // Sin sesion, Java responde el entry point de seguridad: 401 vacio, sin content-type.
  if (error.estado === 401) {
    return reply.code(401).send();
  }
  if (error.forma === 'spring') {
    const timestamp = new Date().toISOString();
    return reply.code(error.estado).type(CONTENT_TYPE_JSON)
      .send(cuerpoSpringDefault(error, ruta, timestamp));
  }
  return reply.code(error.estado).type(CONTENT_TYPE_PROBLEM).send(problemaDe(error, ruta));
}
