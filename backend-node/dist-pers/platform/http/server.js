import Fastify, {} from 'fastify';
import { buildLoggerOptions, pathOnly } from '../observability/logger.js';
import { redactar } from '../redaccion.js';
import { CABECERA_CSRF, verificarCsrf } from '../auth/csrf.js';
import { AlmacenSesiones, leerCookie, NOMBRE_COOKIE_SESION } from '../auth/sesion.js';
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
import pagosPlugin from '../../modules/pagos/index.js';
import planningPlugin from '../../modules/planning/index.js';
import factoryPlugin from '../../modules/factory/index.js';
import compatPlugin, {} from '../../modules/compat/index.js';
import { identidadAlumnoDesde } from '../../modules/acceso/identidad.js';
export const HEALTH_PATH = '/api/demo/v1/health';
const PREFIJO_API = '/api/demo/v1/';
const PREFIJO_WEBHOOKS_PAGOS = '/api/demo/v1/pagos/webhooks/';
/**
 * Modulos sin plugin Fastify todavia (no se registran; ver src/main.ts y docs/node/routes.tsv):
 * - pagos: solo tiene calculo, csv e informes; falta el adaptador HTTP y la persistencia.
 * - araucano: su index.ts exporta dominio puro; falta el plugin con persistencia (migracion 600-699).
 * - planning / knowledge: rutas pendientes de su slot, sin plugin.
 */
// TODO(plataforma): registrar pagos y araucano cuando exporten plugin.
export function buildServer(options) {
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
    app.addHook('onResponse', async (request, reply) => {
        request.log.info({
            method: request.method,
            route: request.routeOptions.url ?? pathOnly(request.url),
            statusCode: reply.statusCode,
        }, 'request completed');
    });
    // Sin sesion, el oraculo responde 401 vacio antes que el CSRF (Spring Security). Con sesion,
    // un mutante sin token CSRF valido es 403 con cuerpo Spring por defecto. acceso valida sus
    // rutas dentro de su plugin; aqui cubrimos el resto de la API propia.
    app.addHook('onRequest', async (request, reply) => {
        const ruta = pathOnly(request.url);
        if (!ruta.startsWith(PREFIJO_API) || ruta === HEALTH_PATH || ruta.startsWith(PREFIJO_WEBHOOKS_PAGOS) || ruta === BASE_ACCESO || ruta.startsWith(`${BASE_ACCESO}/`)) {
            return;
        }
        const registro = almacen.obtener(leerCookie(request.headers.cookie, NOMBRE_COOKIE_SESION));
        if (registro === undefined) {
            return reply.code(401).send();
        }
        try {
            verificarCsrf(request.method, request.headers[CABECERA_CSRF], registro);
        }
        catch (error) {
            if (!(error instanceof AppError))
                throw error;
            return reply.code(403).send(cuerpoSpringDefault(403, ruta));
        }
    });
    app.setErrorHandler((error, request, reply) => {
        const response = errorToResponse(error, { ruta: pathOnly(request.url) });
        if (response.statusCode >= 500) {
            // Solo nombre y codigo: los mensajes de error pueden incluir datos de entrada.
            const name = error instanceof Error ? error.name : 'unknown';
            const code = typeof error === 'object' && error !== null && 'code' in error
                ? String(error.code)
                : undefined;
            request.log.error({ errorName: name, errorCode: code }, 'unhandled error');
        }
        for (const [name, value] of Object.entries(response.headers)) {
            void reply.header(name, value);
        }
        void reply.code(response.statusCode);
        // 401 sin sesion: sin cuerpo ni Content-Type (como Spring Security). Ver docs/CONTRACTS.md.
        if (response.body === undefined)
            return reply.send();
        if (response.headers['content-type'] === undefined)
            void reply.type('application/json; charset=utf-8');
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
    app.get(HEALTH_PATH, async () => ({
        estado: 'ok',
        servicio: 'siu-backend-node',
    }));
    if (options.pool !== undefined) {
        registrarModulos(app, options.pool, almacen, options.compat);
    }
    return app;
}
function registrarModulos(app, pool, almacen, compat) {
    const principalAcceso = (request) => almacen.obtener(leerCookie(request.headers.cookie, NOMBRE_COOKIE_SESION))?.principal;
    const principal = (request) => {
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
    const enteroEnv = (valor, defecto) => {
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
            if (p === undefined)
                return undefined;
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
    const poolTickets = {
        connect: async () => {
            const cliente = await pool.connect();
            return {
                query: async (texto, valores) => (await cliente.query(texto, valores)),
                release: (destruir) => cliente.release(destruir),
            };
        },
    };
    const dbKnowledge = {
        connect: () => pool.connect(),
        query: async (texto, valores) => ({
            rows: (await pool.query(texto, [...(valores ?? [])])).rows,
        }),
    };
    const principalOpcional = (request) => principal(request) ?? undefined;
    // Knowledge: membresia por usuario dentro del tenant de la institucion (la comprueba su repositorio).
    const miembroKnowledge = (request) => {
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
            if (p === undefined)
                return undefined;
            return { usuario: p.usuario, institucion: String(p.institucionId), roles: [p.rol] };
        },
    });
    app.register(knowledgePlugin, { pool: dbKnowledge, resolverPrincipal: miembroKnowledge });
    app.register(planningPlugin, { pool, resolvePrincipal: principalAcceso });
    if (compat !== undefined) {
        app.register(compatPlugin, { pool, credenciales: compat.credenciales, tenantId: compat.tenantId });
    }
    const poolPagos = {
        connect: () => pool.connect(),
        query: async (texto, valores) => (await pool.query(texto, [...(valores ?? [])])),
    };
    app.register(pagosPlugin, { pool: poolPagos, resolvePrincipal: principalAcceso, webhook: { secreto: process.env['PAGOS_WEBHOOK_SECRETO'] ?? '' } });
}
function loggerDe(options) {
    if (options.logging === false) {
        return false;
    }
    const base = buildLoggerOptions(options.config.logLevel);
    return {
        ...base,
        // Censura secretos en cadenas de mensaje y argumentos (ver src/platform/redaccion.ts).
        hooks: {
            logMethod(args, method) {
                method.apply(this, args.map((a) => (typeof a === 'string' ? redactar(a) : a)));
            },
        },
    };
}
//# sourceMappingURL=server.js.map