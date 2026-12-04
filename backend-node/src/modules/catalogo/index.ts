/**
 * Plugin Fastify del modulo catalogo (slice 1: oferta). Rutas bajo /api/demo/v1/catalogo.
 * Errores de dominio como ProblemDetail (RFC 9457), igual que CatalogoExceptionHandler.java.
 * Pendiente (ver docs/node/test-map-catalogo.md): carreras, planes, materias, correlatividades,
 * evaluacion de cursada y certificados (CurriculaController/CertificadoController).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ConnectablePool } from '../../platform/db/pool.js';
import type { Principal } from '../../platform/auth/index.js';
import { cuerpoSpringDefault, errorToResponse } from '../../platform/http/errors.js';
import { exigirDocente, parseId, validarCrearComision, validarCrearPeriodo, listarTurnos } from './dominio.js';
import { CatalogoError, PROBLEM_CONTENT_TYPE, ValidacionBeanError, problemaDe } from './problema.js';
import { registrarRutasCurricula } from './curricula.js';
import {
  emitirCertificadoSobre,
  validarEmitirCertificado,
  verificarCertificadoSobre,
} from './certificados.js';
import {
  comisionesDeDocenteSobre,
  crearComisionSobre,
  crearPeriodoSobre,
  listarComisionesSobre,
  listarPeriodosSobre,
  liberarCupoSobre,
  obtenerComisionSobre,
  reservarCupoSobre,
} from './oferta.js';

export const CATALOGO_PREFIJO = '/api/demo/v1/catalogo';

export interface CatalogoOpciones {
  readonly pool: ConnectablePool;
  /** Principal de la sesion (lo resuelve la plataforma de auth). null = no autenticado. */
  readonly principal: (request: FastifyRequest) => Principal | null;
  /** Codigo de institucion (tenancy de carreras). Equivale a catalogo.institucion de Java. */
  readonly institucion?: string;
}

export default async function catalogoPlugin(app: FastifyInstance, opciones: CatalogoOpciones): Promise<void> {
  const { pool, principal } = opciones;
  const institucion = opciones.institucion ?? 'DEMO-UNIV';

  app.setErrorHandler((error: unknown, request: FastifyRequest, reply: FastifyReply) => {
    const ruta = request.url.split('?')[0] ?? request.url;
    if (error instanceof CatalogoError) {
      return reply.code(error.statusCode).type(PROBLEM_CONTENT_TYPE).send(problemaDe(error, ruta));
    }
    // Validacion de bean y errores 4xx de Fastify (JSON invalido, parametro): cuerpo Spring por defecto, como Java.
    const estado = error instanceof ValidacionBeanError ? 400 : (error as { statusCode?: unknown })?.statusCode;
    if (typeof estado === 'number' && estado >= 400 && estado < 500) {
      return reply.code(estado).type('application/json; charset=utf-8').send(cuerpoSpringDefault(estado, ruta));
    }
    const respuesta = errorToResponse(error);
    for (const [nombre, valor] of Object.entries(respuesta.headers)) {
      void reply.header(nombre, valor);
    }
    return reply.code(respuesta.statusCode).type('application/json; charset=utf-8').send(respuesta.body);
  });

  registrarRutasCurricula(app, { pool, institucion });

  app.get(`${CATALOGO_PREFIJO}/turnos`, async () => listarTurnos());

  app.post(`${CATALOGO_PREFIJO}/periodos`, async (request, reply) => {
    const entrada = validarCrearPeriodo(request.body);
    const dto = await crearPeriodoSobre(pool, entrada);
    return reply.code(201).send(dto);
  });

  app.get(`${CATALOGO_PREFIJO}/periodos`, async () => listarPeriodosSobre(pool));

  app.post(`${CATALOGO_PREFIJO}/materias/:materiaId/periodos/:periodoId/comisiones`, async (request, reply) => {
    const params = request.params as { materiaId: string; periodoId: string };
    const materiaId = parseId(params.materiaId);
    const periodoId = parseId(params.periodoId);
    const entrada = validarCrearComision(request.body);
    const dto = await crearComisionSobre(pool, materiaId, periodoId, entrada);
    return reply.code(201).send(dto);
  });

  app.get(`${CATALOGO_PREFIJO}/periodos/:periodoId/comisiones`, async (request) => {
    const params = request.params as { periodoId: string };
    const query = request.query as { materiaId?: string };
    const periodoId = parseId(params.periodoId);
    const materiaId = query.materiaId === undefined ? undefined : parseId(query.materiaId);
    return listarComisionesSobre(pool, periodoId, materiaId);
  });

  app.get(`${CATALOGO_PREFIJO}/comisiones/:id`, async (request) => {
    const params = request.params as { id: string };
    return obtenerComisionSobre(pool, parseId(params.id));
  });

  app.post(`${CATALOGO_PREFIJO}/comisiones/:id/cupo/reservas`, async (request) => {
    const params = request.params as { id: string };
    return reservarCupoSobre(pool, parseId(params.id));
  });

  app.post(`${CATALOGO_PREFIJO}/comisiones/:id/cupo/liberaciones`, async (request) => {
    const params = request.params as { id: string };
    return liberarCupoSobre(pool, parseId(params.id));
  });

  app.post(`${CATALOGO_PREFIJO}/certificados`, async (request, reply) => {
    const entrada = validarEmitirCertificado(request.body);
    const dto = await emitirCertificadoSobre(pool, institucion, entrada);
    return reply.code(201).send(dto);
  });

  app.get(`${CATALOGO_PREFIJO}/certificados/:codigo/verificacion`, async (request) => {
    const params = request.params as { codigo: string };
    return verificarCertificadoSobre(pool, params.codigo);
  });

  /** Oferta del docente autenticado. El filtro sale de la sesion, no de la URL. */
  app.get(`${CATALOGO_PREFIJO}/docentes/me/comisiones`, async (request) => {
    const p = principal(request);
    if (p === null) {
      throw new CatalogoError(401, 'No autenticado', 'Se requiere autenticacion');
    }
    exigirDocente(p.roles);
    return { comisiones: await comisionesDeDocenteSobre(pool, p.subject) };
  });
}
