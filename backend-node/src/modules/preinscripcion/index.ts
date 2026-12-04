/**
 * Plugin Fastify del modulo preinscripcion (port de PreinscripcionControlador.java +
 * PreinscripcionControladorAdvice.java). Rutas bajo /api/demo/v1/preinscripcion/borradores, mismos
 * verbos, status, cuerpos y propiedades de error que el baseline Java.
 *
 * Registro: app.register(preinscripcionPlugin, { pool, resolveTitular }). El plugin no es
 * fastify-plugin: su setErrorHandler queda encapsulado y solo afecta a estas rutas.
 *
 * resolveTitular: devuelve el identificador del aspirante autenticado, o undefined. Sin titular
 * responde 401 (en Java lo hace el filtro de seguridad antes del controlador).
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { ConnectablePool } from '../../platform/db/pool.js';
import {
  CONTENT_TYPE_JSON,
  CONTENT_TYPE_PROBLEM,
  cuerpoPorDefecto,
  errorPorDefecto,
  PreinscripcionError,
  errorValidacion,
  conflictoDeIntegridad,
  noAutenticada,
  noEncontrada,
  problemaDe,
} from './errores.js';
import { ServicioPreinscripcion, type BorradorVista, type Creacion, type EnvioRespuesta } from './servicio.js';
import { ReglasCampos, pasoDesdeClave, type Datos } from './reglas.js';

export const BASE_PREINSCRIPCION = '/api/demo/v1/preinscripcion/borradores';

const CODIGO = /^[A-Z0-9-]{2,20}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERSION_TEXTO = /^-?\d+$/;

export interface PreinscripcionOpciones {
  readonly pool: ConnectablePool;
  /** Identificador del aspirante autenticado, o undefined si no hay sesion. */
  readonly resolveTitular: (request: FastifyRequest) => string | undefined;
  /** Reloj inyectado (bean Clock de comun en Java). */
  readonly ahora?: () => Date;
}

const preinscripcionPlugin: FastifyPluginAsync<PreinscripcionOpciones> = async (app: FastifyInstance, opciones) => {
  const ahora = opciones.ahora ?? (() => new Date());
  const reglas = new ReglasCampos({ ahora });
  const servicio = new ServicioPreinscripcion(opciones.pool, reglas, ahora);

  app.setErrorHandler((error: unknown, request, reply) => {
    if (error instanceof PreinscripcionError) {
      return enviarProblema(reply, request, error);
    }
    if (isIntegridad(error)) {
      return enviarProblema(reply, request, conflictoDeIntegridad());
    }
    const estado = statusDeFastify(error);
    if (estado !== undefined && estado >= 400 && estado < 500) {
      return enviarProblema(reply, request, errorPorDefecto(estado));
    }
    request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
    return enviarProblema(reply, request, errorPorDefecto(500));
  });

  function titular(request: FastifyRequest): string {
    const quien = opciones.resolveTitular(request);
    if (quien === undefined || quien.trim() === '') {
      throw noAutenticada();
    }
    return quien;
  }

  // POST: 201 al abrir un borrador nuevo; 200 si ya existia uno activo para el periodo y programa.
  app.post(BASE_PREINSCRIPCION, async (request, reply) => {
    const quien = titular(request);
    const cuerpo = validarCrear(request.body);
    const creacion: Creacion = await servicio.crear(quien, cuerpo.periodo, cuerpo.programa);
    return reply.code(creacion.creado ? 201 : 200).type('application/json; charset=utf-8').send(creacion.borrador);
  });

  app.get(BASE_PREINSCRIPCION, async (request) => {
    return servicio.listar(titular(request));
  });

  // Reanudacion: campos, pasos pendientes y version para continuar donde quedo.
  app.get(`${BASE_PREINSCRIPCION}/:id`, async (request): Promise<BorradorVista> => {
    const quien = titular(request);
    const id = parametroUuid(request);
    return servicio.obtener(quien, id);
  });

  // Autosave de un paso. 422 si algun valor tiene formato invalido (no se guarda); 409 si la version es vieja.
  app.put(`${BASE_PREINSCRIPCION}/:id/pasos/:paso`, async (request): Promise<BorradorVista> => {
    const quien = titular(request);
    const id = parametroUuid(request);
    const cuerpo = validarActualizarPaso(request.body);
    const paso = pasoDesdeClave((request.params as { paso: string }).paso);
    if (paso === undefined) {
      throw noEncontrada();
    }
    return servicio.guardarPaso(quien, id, paso, cuerpo.version, cuerpo.campos);
  });

  app.post(`${BASE_PREINSCRIPCION}/:id/enviar`, async (request): Promise<EnvioRespuesta> => {
    const quien = titular(request);
    const id = parametroUuid(request);
    const cuerpo = validarEnviar(request.body);
    return servicio.enviar(quien, id, cuerpo.version);
  });

  app.get(`${BASE_PREINSCRIPCION}/:id/confirmacion`, async (request) => {
    const quien = titular(request);
    const id = parametroUuid(request);
    return servicio.obtenerConfirmacion(quien, id);
  });
};

export default preinscripcionPlugin;

// ---- validacion de cuerpo y path ----

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** @NotBlank + @Pattern(^[A-Z0-9-]{2,20}$) sobre periodo y programa. */
function validarCrear(body: unknown): { periodo: string; programa: string } {
  if (!esObjeto(body)) {
    throw errorValidacion();
  }
  const { periodo, programa } = body;
  if (!codigoValido(periodo) || !codigoValido(programa)) {
    throw errorValidacion();
  }
  return { periodo, programa };
}

function codigoValido(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim() !== '' && CODIGO.test(valor);
}

/** @NotNull Long version: entero (o texto entero, como Jackson). @NotNull Map campos. */
function validarActualizarPaso(body: unknown): { version: number; campos: Datos } {
  if (!esObjeto(body)) {
    throw errorValidacion();
  }
  return { version: versionValida(body['version']), campos: camposValidos(body['campos']) };
}

function validarEnviar(body: unknown): { version: number } {
  if (!esObjeto(body)) {
    throw errorValidacion();
  }
  return { version: versionValida(body['version']) };
}

function versionValida(valor: unknown): number {
  if (typeof valor === 'number' && Number.isSafeInteger(valor)) {
    return valor;
  }
  if (typeof valor === 'string' && VERSION_TEXTO.test(valor) && Number.isSafeInteger(Number(valor))) {
    return Number(valor);
  }
  throw errorValidacion();
}

function camposValidos(valor: unknown): Datos {
  if (!esObjeto(valor)) {
    throw errorValidacion();
  }
  return valor;
}

function validarIdUuid(id: string): string {
  if (!UUID.test(id)) {
    throw errorValidacion();
  }
  return id;
}

function parametroUuid(request: FastifyRequest): string {
  const { id } = request.params as { id: string };
  return validarIdUuid(id);
}

// ---- errores ----

function isIntegridad(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  const codigo = (error as { code: unknown }).code;
  return typeof codigo === 'string' && codigo.startsWith('23');
}

function statusDeFastify(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const valor = (error as { statusCode: unknown }).statusCode;
    return typeof valor === 'number' ? valor : undefined;
  }
  return undefined;
}

function enviarProblema(reply: FastifyReply, request: FastifyRequest, error: PreinscripcionError) {
  const path = request.url.split('?')[0] ?? request.url;
  if (error.porDefecto) {
    // Spring responde application/json sin charset: se envia el texto con la cabecera exacta.
    return reply.code(error.estado).header('content-type', CONTENT_TYPE_JSON).send(Buffer.from(JSON.stringify(cuerpoPorDefecto(error, path))));
  }
  return reply.code(error.estado).type(CONTENT_TYPE_PROBLEM).send(problemaDe(error, path));
}
