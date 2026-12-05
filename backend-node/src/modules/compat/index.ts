/**
 * Plugin Fastify del namespace compat Guarani (/guarani/rest/v1|v2). Encapsulado: no es fastify-plugin.
 *
 * Orden por request:
 *   1. resolverRuta (rutas.ts): ruta fuera del spec -> 404 COMPAT_RUTA_NO_EXISTE;
 *      verbo no declarado para una ruta existente -> 405 con Allow.
 *   2. Basic auth (auth/basic.ts) salvo operaciones publicas (status, info; ADR 0015).
 *      Sin credencial configurada o sin cabecera valida -> 401 con WWW-Authenticate.
 *   3. Gap 501 (RUTAS_GAP_501) o operacion sin handler -> 501 COMPAT_NO_IMPLEMENTADO.
 *      Un 501 nunca cuenta como compatible.
 *   4. Handler v1 (handlers/v1) dentro de withTransaction cuando usa PostgreSQL.
 *
 * Errores en formato application/problem+json con campo `codigo` estable. Sin stack ni valores de entrada.
 * Rutas v2 sin handler responden 501 (no se implementa v2 en este slot).
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyReply } from 'fastify';
import { type ConnectablePool, type TxClient, withTransaction } from '../../platform/db/pool.js';
import { CABECERA_WWW_AUTHENTICATE, type CredencialesBasic, verificarBasic } from './auth/basic.js';
import {
  configLimiteBasicDesdeEntorno,
  permitirIntentoDesde,
  registrarFalloBasic,
} from './auth/limite-basic.js';
import { crearHandlersV1 } from './handlers/v1/index.js';
import { CODIGO_CUERPO_ILEGIBLE, type ContextoCompat, ErrorCompat, type HandlerCompat } from './handlers/v1/tipos.js';
import { cuerpoSpringDefault } from '../../platform/http/errors.js';
import { HANDLERS_V2, type ContextoV2 } from './handlers/v2/index.js';
import { crearPropuestasStore } from './store/propuestasStore.js';
import { RUTAS_GAP_501, resolverRuta } from './rutas.js';

export const PREFIJO_COMPAT = '/guarani/rest';

export interface CompatOpciones {
  readonly pool: ConnectablePool;
  /** Credenciales Basic sinteticas; undefined => todo lo protegido responde 401 (fail closed). */
  readonly credenciales: CredencialesBasic | undefined;
  /** Tenant de las operaciones; los stores filtran por este valor. */
  readonly tenantId: string;
}

const CONTENT_TYPE_PROBLEM = 'application/problem+json';

const TITULOS: Readonly<Record<number, string>> = {
  400: 'Solicitud invalida',
  401: 'No autenticado',
  404: 'Ruta no existe',
  429: 'Demasiadas solicitudes',
  405: 'Metodo no permitido',
  409: 'Conflicto',
  412: 'Precondicion fallida',
  500: 'Error interno',
  501: 'No implementado',
};

function problema(reply: FastifyReply, status: number, codigo: string, detalle: string): FastifyReply {
  return reply
    .code(status)
    .type(CONTENT_TYPE_PROBLEM)
    .send({ type: 'about:blank', title: TITULOS[status] ?? 'Error', status, detail: detalle, codigo });
}

const TITULOS_V1: Readonly<Record<number, string>> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  412: 'Precondition Failed',
  500: 'Internal Server Error',
  501: 'Not Implemented',
};

/** Error de handler v1 con la forma del oraculo Java: { detail, instance, status, title, codigo }. */
function problemaV1(reply: FastifyReply, status: number, codigo: string, detalle: string, instancia: string): FastifyReply {
  return reply
    .code(status)
    .type(CONTENT_TYPE_PROBLEM)
    .send({ detail: detalle, instance: instancia, status, title: TITULOS_V1[status] ?? 'Error', codigo });
}

function rutaDe(url: string): string {
  const ruta = new URL(url, 'http://localhost').pathname;
  return ruta.length > 1 && ruta.endsWith('/') ? ruta.slice(0, -1) : ruta;
}

function decodificar(segmento: string): string {
  try {
    return decodeURIComponent(segmento);
  } catch {
    return segmento;
  }
}

/** Extrae {nombre} de la plantilla del spec a partir de la ruta real. */
export function extraerParametros(plantilla: string, ruta: string): Record<string, string> {
  const pa = plantilla.split('/');
  const ra = ruta.split('/');
  const salida: Record<string, string> = {};
  pa.forEach((seg, i) => {
    if (seg.startsWith('{')) salida[seg.slice(1, -1)] = decodificar(ra[i] ?? '');
  });
  return salida;
}

function consultaDe(query: unknown): Record<string, string | undefined> {
  const salida: Record<string, string | undefined> = {};
  if (typeof query !== 'object' || query === null) return salida;
  for (const [clave, valor] of Object.entries(query)) {
    if (typeof valor === 'string') salida[clave] = valor;
    else if (Array.isArray(valor) && typeof valor[0] === 'string') salida[clave] = valor[0];
  }
  return salida;
}

function ifMatchDe(cabecera: string | string[] | undefined): string | undefined {
  const valor = Array.isArray(cabecera) ? cabecera[0] : cabecera;
  if (valor === undefined) return undefined;
  return valor.trim().replace(/^W\//, '').replace(/^"(.*)"$/, '$1');
}

const compatPlugin: FastifyPluginAsync<CompatOpciones> = async (app: FastifyInstance, opciones) => {
  const handlers: Readonly<Record<number, HandlerCompat>> = crearHandlersV1();
  const handlersV2 = new Map(HANDLERS_V2.map((h) => [h.op.id, h] as const));
  const propuestas = crearPropuestasStore();
  const cfgLimiteBasic = configLimiteBasicDesdeEntorno(process.env);
  const permitirBasic = permitirIntentoDesde(opciones.pool);

  // Cuerpo JSON vacio = sin cuerpo (null en Java, required=false): lo resuelve cada handler con su mensaje.
  // Malformado: error 400 que errorToResponse traduce al Spring por defecto.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_request, texto, done) => {
    if (typeof texto !== 'string' || texto.trim() === '') {
      done(null, undefined);
      return;
    }
    try {
      done(null, JSON.parse(texto));
    } catch {
      done(Object.assign(new Error('JSON invalido'), { statusCode: 400, code: 'FST_ERR_CTP_INVALID_JSON_BODY' }));
    }
  });

  app.all(`${PREFIJO_COMPAT}/*`, async (request, reply) => {
    const ruta = rutaDe(request.url);
    const resolucion = resolverRuta(request.method, ruta);

    if (resolucion.tipo === 'ruta_inexistente') {
      return problema(reply, 404, 'COMPAT_RUTA_NO_EXISTE', 'La ruta no existe en el spec Guarani compat');
    }
    if (resolucion.tipo === 'metodo_no_permitido') {
      reply.header('allow', resolucion.allow.join(', '));
      return problema(reply, 405, 'COMPAT_METODO_NO_PERMITIDO', 'Metodo no declarado para esta ruta');
    }

    const op = resolucion.op;
    if (!op.publica) {
      const auth = verificarBasic(
        typeof request.headers.authorization === 'string' ? request.headers.authorization : undefined,
        opciones.credenciales,
      );
      if (!auth.ok) {
        const dentroDeLimite = await registrarFalloBasic(permitirBasic, request.ip, cfgLimiteBasic).catch(() => true);
        if (!dentroDeLimite) {
          reply.header('retry-after', String(Math.ceil(cfgLimiteBasic.ventanaMs / 1000)));
          return problema(reply, 429, 'COMPAT_DEMASIADOS_INTENTOS', 'Demasiados intentos Basic fallidos; reintente mas tarde');
        }
        reply.header('www-authenticate', CABECERA_WWW_AUTHENTICATE);
        return problema(reply, 401, 'COMPAT_NO_AUTENTICADO', 'Se requiere autenticacion Basic');
      }
    }

    if (op.version === 'v2') {
      const h2 = handlersV2.get(op.id);
      if (h2 === undefined) {
        return problema(reply, 501, 'COMPAT_NO_IMPLEMENTADO', 'Operacion v2 sin handler; no cuenta como compatible');
      }
      const respuesta = await withTransaction(opciones.pool, (tx) =>
        h2.ejecutar(
          { tenantId: opciones.tenantId, tx, propuestas } satisfies ContextoV2,
          { ruta, params: extraerParametros(op.ruta, ruta), query: consultaDe(request.query), body: request.body },
        ),
      );
      if (!('body' in respuesta) || respuesta.body === null) {
        return reply.code(respuesta.status).send();
      }
      if (respuesta.status >= 400) {
        reply.type('tipo' in respuesta && respuesta.tipo === 'spring' ?'application/json; charset=utf-8' : CONTENT_TYPE_PROBLEM);
      }
      return reply.code(respuesta.status).send(respuesta.body);
    }

    const handler = handlers[op.id];
    if (resolucion.gap || handler === undefined || RUTAS_GAP_501.includes(op.ruta)) {
      return problema(reply, 501, 'COMPAT_NO_IMPLEMENTADO', 'Operacion sin fuente publica para responder; no cuenta como compatible');
    }

    const contexto: ContextoCompat = {
      tenantId: opciones.tenantId,
      params: extraerParametros(op.ruta, ruta),
      query: consultaDe(request.query),
      cuerpo: request.body,
      ifMatch: ifMatchDe(request.headers['if-match']),
      transaccion: <T>(fn: (tx: TxClient) => Promise<T>) => withTransaction(opciones.pool, fn),
    };

    try {
      const respuesta = await handler(contexto);
      if (respuesta.cabeceras !== undefined) {
        for (const [nombre, valor] of Object.entries(respuesta.cabeceras)) reply.header(nombre, valor);
      }
      reply.code(respuesta.status);
      if (respuesta.cuerpo === undefined) return reply.send();
      return reply.send(respuesta.cuerpo);
    } catch (error) {
      if (error instanceof ErrorCompat && error.codigo === CODIGO_CUERPO_ILEGIBLE) {
        return reply.code(400).type('application/json; charset=utf-8').send(cuerpoSpringDefault(400, ruta));
      }
      if (error instanceof ErrorCompat) {
        return problemaV1(reply, error.status, error.codigo, error.message, ruta);
      }
      if (typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '23505') {
        return problema(reply, 409, 'COMPAT_CONFLICTO', 'Ya existe un registro con esa clave');
      }
      request.log.error({ errorName: error instanceof Error ? error.name : 'unknown', operacion: op.id }, 'compat handler failed');
      return problema(reply, 500, 'ERROR_INTERNO', 'Error interno del servidor');
    }
  });
};

export default compatPlugin;
export { compatPlugin };
