import { readFileSync } from 'node:fs';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest, type FastifyServerOptions } from 'fastify';
import type { AppConfig } from '../config/index.js';
import type { ConnectablePool } from '../db/pool.js';
import { buildLoggerOptions, pathOnly } from '../observability/logger.js';
import { redactar } from '../redaccion.js';
import { CABECERA_CSRF, verificarCsrf } from '../auth/csrf.js';
import { AlmacenSesiones, leerCookie, NOMBRE_COOKIE_SESION } from '../auth/sesion.js';
import type { PrincipalAcceso } from '../auth/principal.js';
import type { Principal } from '../auth/index.js';
import { AppError, cuerpoSpringDefault, errorToResponse } from './errors.js';
import { registrarCabecerasOraculo } from './cabeceras.js';
import { accesoPlugin, BASE_ACCESO } from '../../modules/acceso/index.js';
import { limitesLoginDesdeEntorno } from '../../modules/acceso/servicio.js';
import { OPCIONES_RECUPERACION_POR_DEFECTO, recuperacionPlugin } from '../../modules/acceso/recuperacion.js';

import { ClaveHasher } from '../../modules/acceso/clave-hasher.js';
import { LimitadorTasa } from '../../modules/acceso/limitador-tasa.js';
import catalogoPlugin from '../../modules/catalogo/index.js';
import inscripcionPlugin from '../../modules/inscripcion/index.js';
import notasPlugin from '../../modules/notas/index.js';
import preinscripcionPlugin from '../../modules/preinscripcion/index.js';
import interopPlugin from '../../modules/interop/index.js';
import tableroPlugin from '../../modules/tablero/index.js';
import simuladorPlugin from '../../modules/simulador/index.js';
import ticketsPlugin from '../../modules/tickets/index.js';
import araucanoPlugin from '../../modules/araucano/index.js';
import knowledgePlugin from '../../modules/knowledge/index.js';
import { pluginAuditoriaBorrado } from '../../modules/knowledge/auditoria-borrado.rutas.js';
import type { Fila, KnowledgeDb } from '../../modules/knowledge/repositorio.js';
import type { Principal as MiembroKnowledge } from '../../modules/knowledge/acl/alcance.js';
import type { ClienteSql, PoolSql, ResultadoSql } from '../../modules/tickets/repositorio.js';
import type { PoolPagos } from '../../modules/pagos/servicio.js';
import pagosPlugin from '../../modules/pagos/index.js';
import planningPlugin from '../../modules/planning/index.js';
import escenariosPlugin from '../../modules/planning/escenarios/rutas.js';
import factoryPlugin from '../../modules/factory/index.js';
import compatPlugin, { type CompatOpciones } from '../../modules/compat/index.js';
import { identidadAlumnoDesde } from '../../modules/acceso/identidad.js';

export const HEALTH_PATH = '/api/demo/v1/health';
export const READY_PATH = '/api/demo/v1/health/ready';

export type ManifiestoMigraciones =
  | { readonly ok: true; readonly versiones: readonly number[] }
  | { readonly ok: false; readonly id: string; readonly motivo: string };

export type DecisionMigraciones = {
  readonly listo: boolean;
  readonly id?: string;
  readonly motivo?: string;
  readonly faltantes?: readonly number[];
  readonly duplicados?: readonly number[];
};

const RUTA_MANIFESTO = new URL('../../../db/canonico/manifest.sha256.json', import.meta.url);
const ID_MANIFESTO = 'ERR_MANIFIESTO_MIGRACIONES';

/** Lee el conjunto de versiones canonicas. Si falla, la decision debe cerrarse. */
export function leerVersionesCanonicas(ruta: string | URL = RUTA_MANIFESTO): ManifiestoMigraciones {
  const invalido = (motivo: string): ManifiestoMigraciones => ({ ok: false, id: ID_MANIFESTO, motivo });
  let contenido: string;
  try {
    contenido = readFileSync(ruta, 'utf8');
  } catch {
    return invalido('manifiesto de migraciones ilegible');
  }
  let datos: unknown;
  try {
    datos = JSON.parse(contenido);
  } catch {
    return invalido('manifiesto de migraciones invalido');
  }
  if (!Array.isArray(datos) || datos.length === 0) return invalido('manifiesto sin migraciones');
  const versiones: number[] = [];
  for (const entrada of datos) {
    const nombre = typeof entrada === 'object' && entrada !== null && 'file' in entrada
      ? String((entrada as { file: unknown }).file)
      : '';
    const coincide = /^V(\d+)__.+\.sql$/.exec(nombre);
    if (coincide?.[1] === undefined) return invalido('entrada de migracion invalida en el manifiesto');
    versiones.push(Number(coincide[1]));
  }
  if (new Set(versiones).size !== versiones.length) return invalido('versiones duplicadas en el manifiesto');
  return { ok: true, versiones };
}

export const MANIFIESTO_MIGRACIONES: ManifiestoMigraciones = leerVersionesCanonicas();

/** Valida el CONJUNTO de versiones aplicadas; un conteo correcto con huecos no basta. */
export function evaluarMigraciones(
  aplicadas: readonly (string | number)[] | undefined,
  manifiesto: ManifiestoMigraciones = MANIFIESTO_MIGRACIONES,
): DecisionMigraciones {
  if (!manifiesto.ok) return { listo: false, id: manifiesto.id, motivo: manifiesto.motivo };
  if (aplicadas === undefined || aplicadas.length === 0) {
    return { listo: false, id: 'ERR_MIGRACIONES_AUSENTES', motivo: 'sin migraciones aplicadas' };
  }
  const numeros: number[] = [];
  for (const valor of aplicadas) {
    const texto = String(valor ?? '');
    if (!/^\d+$/.test(texto)) {
      return { listo: false, id: 'ERR_MIGRACIONES_INVALIDAS', motivo: 'version de migracion invalida en el historial' };
    }
    numeros.push(Number(texto));
  }
  const vistos = new Set(numeros);
  if (vistos.size !== numeros.length) {
    const duplicados = numeros.filter((numero, indice) => numeros.indexOf(numero) !== indice);
    return {
      listo: false,
      id: 'ERR_MIGRACIONES_DUPLICADAS',
      motivo: 'versiones duplicadas en el historial',
      duplicados: [...new Set(duplicados)].sort((a, b) => a - b),
    };
  }
  const faltantes = manifiesto.versiones.filter((version) => !vistos.has(version));
  if (faltantes.length > 0) {
    return { listo: false, id: 'ERR_MIGRACIONES_INCOMPLETAS', motivo: 'migraciones incompletas', faltantes };
  }
  return { listo: true };
}

const PREFIJO_API = '/api/demo/v1/';
const CSP_SEGURIDAD = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
const PREFIJO_WEBHOOKS_PAGOS = '/api/demo/v1/pagos/webhooks/';

/** Pool de la plataforma: conexion transaccional (acceso, limitador) y consulta directa (tablero). */
export type PoolPlataforma = ConnectablePool & {
  query(text: string, values: readonly unknown[]): Promise<{ rows: unknown[] }>;
};

export interface BuildServerOptions {
  readonly config: AppConfig;
  /** Tests pueden pasar false para silenciar el logger. */
  readonly logging?: boolean;
  /**
   * Pool de base de datos. Sin pool solo quedan montadas las rutas de plataforma (health, 404);
   * los modulos con persistencia no se registran.
   */
  readonly pool?: PoolPlataforma;
  /** Almacen de sesiones compartido por acceso y por el resto de los modulos. Por defecto, uno nuevo. */
  readonly sesiones?: AlmacenSesiones;
  /** Credenciales Basic y tenant de la compatibilidad Toba (/guarani/rest). */
  readonly compat?: Pick<CompatOpciones, 'credenciales' | 'tenantId'>;
}

export interface HealthBody {
  readonly estado: 'ok';
  readonly servicio: 'siu-backend-node';
}

/**
 * Modulos sin plugin Fastify todavia (no se registran; ver src/main.ts y docs/node/routes.tsv):
 * - pagos: solo tiene calculo, csv e informes; falta el adaptador HTTP y la persistencia.
 * - araucano: su index.ts exporta dominio puro; falta el plugin con persistencia (migracion 600-699).
 * - planning / knowledge: rutas pendientes de su slot, sin plugin.
 */
// TODO(plataforma): registrar pagos y araucano cuando exporten plugin.

export function buildServer(options: BuildServerOptions): FastifyInstance {
  const { config } = options;
  const almacen = options.sesiones ?? new AlmacenSesiones();
  const app = Fastify({
    logger: loggerDe(options),
    // El acceso se registra en onResponse con ruta plantilla, sin query ni cuerpo.
    disableRequestLogging: true,
    bodyLimit: config.bodyLimitBytes,
    return503OnClosing: true,
    trustProxy: false,
  });

  // Cabeceras de seguridad y Content-Type igual al oraculo Java (global, no por modulo).
  registrarCabecerasOraculo(app);

  // Cabeceras de seguridad propias. CSP pensada para la UI estatica (sin scripts inline, sin CDN).
  // HSTS solo en produccion o cuando la peticion llega por HTTPS.
  app.addHook('onSend', async (request: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    reply.header('content-security-policy', CSP_SEGURIDAD);
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'DENY');
    reply.header('referrer-policy', 'strict-origin-when-cross-origin');
    if (config.nodeEnv === 'production' || request.protocol === 'https') {
      reply.header('strict-transport-security', 'max-age=31536000; includeSubDomains');
    }
    return payload;
  });

  app.addHook('onResponse', async (request, reply) => {
    request.log.info(
      {
        method: request.method,
        route: request.routeOptions.url ?? pathOnly(request.url),
        statusCode: reply.statusCode,
      },
      'request completed',
    );
  });

  // Sin sesion, el oraculo responde 401 vacio antes que el CSRF (Spring Security). Con sesion,
  // un mutante sin token CSRF valido es 403 con cuerpo Spring por defecto. acceso valida sus
  // rutas dentro de su plugin; aqui cubrimos el resto de la API propia.
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const ruta = pathOnly(request.url);
    if (!ruta.startsWith(PREFIJO_API) || ruta === HEALTH_PATH || ruta === READY_PATH || ruta.startsWith(PREFIJO_WEBHOOKS_PAGOS) || ruta === BASE_ACCESO || ruta.startsWith(`${BASE_ACCESO}/`)) {
      return;
    }
    const registro = almacen.obtener(leerCookie(request.headers.cookie, NOMBRE_COOKIE_SESION));
    if (registro === undefined) {
      return reply.code(401).send();
    }
    try {
      verificarCsrf(request.method, request.headers[CABECERA_CSRF], registro);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      return reply.code(403).send(cuerpoSpringDefault(403, ruta));
    }
  });

  app.setErrorHandler((error: unknown, request, reply) => {
    const response = errorToResponse(error, { ruta: pathOnly(request.url) });
    if (response.statusCode >= 500) {
      // Solo nombre y codigo: los mensajes de error pueden incluir datos de entrada.
      const name = error instanceof Error ? error.name : 'unknown';
      const code = typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : undefined;
      request.log.error({ errorName: name, errorCode: code }, 'unhandled error');
    }
    for (const [name, value] of Object.entries(response.headers)) {
      void reply.header(name, value);
    }
    void reply.code(response.statusCode);
    // 401 sin sesion: sin cuerpo ni Content-Type (como Spring Security). Ver docs/CONTRACTS.md.
    if (response.body === undefined) return reply.send();
    if (response.headers['content-type'] === undefined) void reply.type('application/json; charset=utf-8');
    return reply.send(response.body);
  });

  // Ruta inexistente: cuerpo Spring por defecto (como el oraculo Java con sesion).
  // Sin sesion el oraculo responde 401 vacio incluso para rutas inexistentes (Spring Security va antes).
  app.setNotFoundHandler((request, reply) => {
    const ruta = pathOnly(request.url);
    if (almacen.obtener(leerCookie(request.headers.cookie, NOMBRE_COOKIE_SESION)) === undefined) {
      return reply.code(401).send();
    }
    return reply.code(404).send(cuerpoSpringDefault(404, ruta));
  });

  app.get(HEALTH_PATH, async (): Promise<HealthBody> => ({
    estado: 'ok',
    servicio: 'siu-backend-node',
  }));

  // Ready: el CONJUNTO de versiones canonicas esta aplicado. Sin DSN, SQL ni stacktrace hacia afuera.
  app.get(READY_PATH, async (_request, reply) => {
    if (options.pool === undefined) {
      return reply.code(503).send({
        estado: 'no-listo',
        id: 'ERR_BASE_DATOS',
        motivo: 'sin base de datos configurada',
      });
    }
    try {
      const r = await options.pool.query(
        "SELECT version FROM flyway_schema_history WHERE success = true AND version ~ '^[0-9]+$'",
        [],
      );
      const aplicadas: (string | number)[] = r.rows.map((fila) => {
        const version = (fila as { version?: unknown }).version;
        return typeof version === 'string' || typeof version === 'number' ? version : String(version);
      });
      const decision = evaluarMigraciones(aplicadas);
      if (!decision.listo) {
        return reply.code(503).send({
          estado: 'no-listo',
          id: decision.id ?? 'ERR_MIGRACIONES',
          motivo: decision.motivo ?? 'base de datos no lista',
          ...(decision.faltantes === undefined ? {} : { faltantes: decision.faltantes }),
          ...(decision.duplicados === undefined ? {} : { duplicados: decision.duplicados }),
        });
      }
      const ultima = Math.max(...aplicadas.map((version) => Number(version)));
      return {
        estado: 'ok',
        servicio: 'siu-backend-node',
        baseDatos: 'ok',
        migraciones: {
          total: MANIFIESTO_MIGRACIONES.ok ? MANIFIESTO_MIGRACIONES.versiones.length : 0,
          ultima,
        },
      };
    } catch (error) {
      registrarFalloReady(app, error);
      return reply.code(503).send({ estado: 'no-listo', id: 'ERR_BASE_DATOS', motivo: 'base de datos no disponible' });
    }
  });

  if (options.pool !== undefined) {
    registrarModulos(app, options.pool, almacen, options.compat);
  }

  return app;
}

function registrarModulos(
  app: FastifyInstance,
  pool: PoolPlataforma,
  almacen: AlmacenSesiones,
  compat: BuildServerOptions['compat'],
): void {
  const principalAcceso = (request: FastifyRequest): PrincipalAcceso | undefined =>
    almacen.obtener(leerCookie(request.headers.cookie, NOMBRE_COOKIE_SESION))?.principal;
  const principal = (request: FastifyRequest): Principal | null => {
    const p = principalAcceso(request);
    return p === undefined ? null : { subject: p.usuario, tenantId: p.institucionCodigo, roles: [`ROLE_${p.rol}`, `INSTITUCION_${p.institucionId}`] };
  };

  app.register(accesoPlugin, {
    pool,
    hasher: new ClaveHasher(),
    limitador: new LimitadorTasa(pool),
    limitesLogin: limitesLoginDesdeEntorno(),
    almacen,
  });
  // Limites de recuperacion por entorno (demo/e2e). Default = AccesoProperties.java (20 por IP, 3 por usuario por hora).
  const enteroEnv = (valor: string | undefined, defecto: number): number => {
    const n = Number(valor);
    return valor !== undefined && valor.trim() !== '' && Number.isInteger(n) && n > 0 ? n : defecto;
  };
  app.register(recuperacionPlugin, {
    pool,
    hasher: new ClaveHasher(),
    cerrarSesiones: async (usuarioId, institucionId) => {
      almacen.cerrarDeUsuario(usuarioId, institucionId);
    },
    opciones: {
      ...OPCIONES_RECUPERACION_POR_DEFECTO,
      recuperacionPorIp: enteroEnv(process.env['RECUPERACION_MAX_IP'], OPCIONES_RECUPERACION_POR_DEFECTO.recuperacionPorIp),
      recuperacionPorUsuario: enteroEnv(process.env['RECUPERACION_MAX_USUARIO'], OPCIONES_RECUPERACION_POR_DEFECTO.recuperacionPorUsuario),
    },
  });
  app.register(catalogoPlugin, { pool, principal });
  app.register(inscripcionPlugin, { pool, resolveIdentidad: (request) => identidadAlumnoDesde(principalAcceso(request)) });
  app.register(notasPlugin, {
    pool,
    // Notas compara roles sin prefijo (ADMIN, DOCENTE) y tenant como texto de INSTITUCION_<x>.
    resolveSesion: (request) => {
      const p = principalAcceso(request);
      if (p === undefined) return undefined;
      return { usuario: p.usuario, institucion: String(p.institucionId), roles: [p.rol] };
    },
  });
  app.register(preinscripcionPlugin, {
    pool,
    resolveTitular: (request) => principalAcceso(request)?.usuario,
  });
  app.register(interopPlugin, { pool, principal });
  app.register(tableroPlugin, { db: pool, principal });
  app.register(factoryPlugin, { principal });
  app.register(simuladorPlugin, {
    pool,
    resolveSesion: (request) => {
      const p = principalAcceso(request);
      return p === undefined ? undefined : { usuario: p.usuario };
    },
  });
  // Adaptadores de tipo: pg devuelve filas `any`; los modulos piden filas tipadas.
  const poolTickets: PoolSql = {
    connect: async (): Promise<ClienteSql> => {
      const cliente = await pool.connect();
      return {
        query: async (texto, valores): Promise<ResultadoSql> => (await cliente.query(texto, valores)) as ResultadoSql,
        release: (destruir) => cliente.release(destruir),
      };
    },
  };
  const dbKnowledge: KnowledgeDb = {
    connect: () => pool.connect(),
    query: async (texto, valores) => ({
      rows: ((await pool.query(texto, [...(valores ?? [])])) as { rows: Fila[] }).rows,
    }),
  };
  const principalOpcional = (request: FastifyRequest): Principal | undefined => principal(request) ?? undefined;
  // Knowledge: membresia por usuario dentro del tenant de la institucion (la comprueba su repositorio).
  const miembroKnowledge = (request: FastifyRequest): MiembroKnowledge | undefined => {
    const p = principalAcceso(request);
    return p === undefined ? undefined : { tenantId: p.institucionCodigo, memberId: p.usuario };
  };
  app.register(ticketsPlugin, { pool: poolTickets, resolveSesion: principalOpcional });
  app.register(araucanoPlugin, {
    pool,
    // Mismas banderas que el oraculo Java (araucano.sintetico.habilitado y
    // araucano.export.permitir-layout-provisional). Apagadas por defecto; solo demo local.
    sinteticoHabilitado: process.env['ARAUCANO_SINTETICO_HABILITADO'] === 'true',
    layoutProvisionalPermitido: process.env['ARAUCANO_EXPORT_PERMITIR_LAYOUT_PROVISIONAL'] === 'true',
    resolveSesion: (request) => {
      const p = principalAcceso(request);
      if (p === undefined) return undefined;
      return { usuario: p.usuario, institucion: String(p.institucionId), roles: [p.rol] };
    },
  });
  app.register(knowledgePlugin, { pool: dbKnowledge, resolverPrincipal: miembroKnowledge });
  app.register(pluginAuditoriaBorrado, {
    pool: dbKnowledge,
    resolverPrincipal: miembroKnowledge,
    resolverRol: (request) => principalAcceso(request)?.rol,
  });
  app.register(planningPlugin, { pool, resolvePrincipal: principalAcceso });
  app.register(escenariosPlugin, { pool, resolvePrincipal: principalAcceso });
  if (compat !== undefined) {
    app.register(compatPlugin, { pool, credenciales: compat.credenciales, tenantId: compat.tenantId });
  }
  const poolPagos: PoolPagos = {
    connect: () => pool.connect(),
    query: async (texto, valores) => (await pool.query(texto, [...(valores ?? [])])) as never,
  };
  app.register(pagosPlugin, { pool: poolPagos, resolvePrincipal: principalAcceso, webhook: { secreto: process.env['PAGOS_WEBHOOK_SECRETO'] ?? '' } });
}

function loggerDe(options: BuildServerOptions): NonNullable<FastifyServerOptions['logger']> {
  if (options.logging === false) {
    return false;
  }
  const base = buildLoggerOptions(options.config.logLevel);
  return {
    ...base,
    // Censura secretos en cadenas de mensaje y argumentos (ver src/platform/redaccion.ts).
    hooks: {
      logMethod(args, method) {
        method.apply(this, args.map((a) => (typeof a === 'string' ? redactar(a) : a)) as typeof args);
      },
    },
  };
}

function registrarFalloReady(app: FastifyInstance, error: unknown): void {
  app.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'ready: base no disponible');
}
