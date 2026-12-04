/**
 * Plugin Fastify del modulo pagos (port de PagosController.java, PagosWebhookController.java y
 * PagosErrorHandler.java). Rutas bajo /api/demo/v1/pagos con los mismos verbos, status y cuerpos que Java.
 *
 * Registro: `app.register(pagosPlugin, { pool, resolvePrincipal, webhook, reloj })` desde el servidor,
 * junto a inscripcion. El plugin NO es fastify-plugin: su setErrorHandler y su parser JSON quedan
 * encapsulados. El webhook autentica por firma HMAC sobre el cuerpo crudo (S-04, E-06): sin sesion.
 * Nota: el guard global de sesion de server.ts exige cookie en todo /api/demo/v1/*; el webhook
 * necesita una excepcion alli (como la SecurityFilterChain de Java).
 */
import { createHash } from 'node:crypto';
import { ServicioPagos } from './servicio.js';
import { aCentavos, aCentavosBig, numeroJsonCrudo } from './dinero.js';
import { errorDeValidacionEvento, parsearEvento } from './evento.js';
import { parsearTimestamp, verificarWebhook, CABECERA_FIRMA, CABECERA_TIMESTAMP } from './firma.js';
import { PagosError, pagosError, problemaDePagos, CONTENT_TYPE_PROBLEM } from './errores.js';
export const BASE_PAGOS = '/api/demo/v1/pagos';
export const PREFIJO_WEBHOOKS = `${BASE_PAGOS}/webhooks/`;
const CABECERA_IDEMPOTENCIA = 'idempotency-key';
const RE_IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{8,64}$/;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_MONTO_ENTRADA = /^\d{1,10}(\.\d{1,2})?$/;
const ROL_ADMIN = 'ADMIN';
const ROL_ANALISTA = 'ANALISTA';
function puedeAdministrar(p) {
    return p.rol === ROL_ADMIN || p.rol === ROL_ANALISTA;
}
/** La autoridad sobre el tenant es obligatoria: sin ella el sandbox responde 403 INSTITUCION_AUSENTE. */
function exigirInstitucion(p) {
    if (typeof p.institucionId !== 'number' || !Number.isInteger(p.institucionId) || p.institucionId <= 0) {
        throw pagosError.institucionAusente();
    }
}
function puedeVer(p, pagadorRef) {
    return pagadorRef === p.usuario || puedeAdministrar(p);
}
/** Valida el cuerpo como SolicitudOrden de Java (@NotBlank, @Size, @DecimalMin, @Digits). */
function validarSolicitudOrden(cuerpo) {
    if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
        return undefined;
    }
    const c = cuerpo;
    const { institucion, concepto, moneda } = c;
    if (typeof institucion !== 'string' || institucion.trim() === '' || institucion.length > 16)
        return undefined;
    if (typeof concepto !== 'string' || concepto.trim() === '' || concepto.length > 200)
        return undefined;
    if (typeof moneda !== 'string' || moneda.length !== 3)
        return undefined;
    let monto;
    if (typeof c.monto === 'number' && Number.isFinite(c.monto)) {
        monto = String(c.monto);
    }
    else if (typeof c.monto === 'string') {
        monto = c.monto;
    }
    else {
        return undefined;
    }
    if (!RE_MONTO_ENTRADA.test(monto) || aCentavosBig(monto) < 1n)
        return undefined;
    return { institucion, concepto, monto, moneda };
}
function ordenDto(o) {
    return {
        id: o.id,
        referencia: o.referencia,
        estado: o.estado,
        institucion: o.institucionCodigo,
        concepto: o.concepto,
        monto: o.monto,
        moneda: o.moneda,
        creadoEn: o.creadoEn,
        actualizadoEn: o.actualizadoEn,
        checkoutSandbox: `sandbox://pagos/checkout/${o.referencia}`,
    };
}
function estadoUi(estado) {
    switch (estado) {
        case 'ACREDITADA': return 'confirmado';
        case 'RECHAZADA': return 'rechazado';
        default: return 'pendiente';
    }
}
function estadoWebhookHttp(r) {
    switch (r) {
        case 'APLICADO':
        case 'DUPLICADO':
        case 'IGNORADO_ESTADO':
            return 200;
        case 'RECHAZADO_MONTO':
            return 422;
        case 'REFERENCIA_DESCONOCIDA':
            return 404;
        case 'REQUIERE_REVISION':
            return 409;
    }
}
/** Cuerpo JSON con numeros crudos donde Java serializa BigDecimal/long (conciliacion). */
function conciliacionJson(r) {
    const porMoneda = r.porMoneda.map((t) => `{"moneda":${JSON.stringify(t.moneda)},"asientos":${t.asientos},`
        + `"debe":${numeroJsonCrudo(t.debe)},"haber":${numeroJsonCrudo(t.haber)}}`).join(',');
    const eventos = r.eventosPorResultado.map(([k, n]) => `${JSON.stringify(k)}:${n}`).join(',');
    return `{"desde":${JSON.stringify(r.desde)},"hasta":${JSON.stringify(r.hasta)},"cuadra":${r.cuadra},`
        + `"porMoneda":[${porMoneda}],"asientosDesbalanceados":${r.asientosDesbalanceados},`
        + `"acreditadasSinAsiento":${r.acreditadasSinAsiento},"eventosPorResultado":{${eventos}}}`;
}
const pagosPlugin = async (app, opciones) => {
    const servicio = new ServicioPagos(opciones.pool, opciones.reloj === undefined ? {} : { reloj: opciones.reloj });
    const webhook = opciones.webhook ?? {};
    const reloj = opciones.reloj ?? (() => new Date());
    // Cuerpo crudo para la firma: el parser JSON de este plugin entrega Buffer; cada ruta lo interpreta.
    app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, cuerpo, hecho) => {
        hecho(null, cuerpo);
    });
    app.setErrorHandler((error, request, reply) => {
        if (error instanceof PagosError) {
            return enviarProblema(reply, error, rutaDe(request));
        }
        const estado = error.statusCode;
        if (typeof estado === 'number' && estado >= 400 && estado < 500) {
            return respuestaValidacion(request, reply);
        }
        request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
        return reply.code(500).type(CONTENT_TYPE_PROBLEM).send({
            type: 'about:blank', title: 'Internal Server Error', status: 500,
            detail: 'An unexpected error occurred', codigo: 'INTERNAL',
        });
    });
    function enviarProblema(reply, error, instance) {
        return reply.code(error.estado).type(CONTENT_TYPE_PROBLEM).send(problemaDePagos(error, instance));
    }
    function principal(request) {
        return opciones.resolvePrincipal(request);
    }
    function leerJson(request) {
        const crudo = request.body;
        if (!Buffer.isBuffer(crudo))
            return undefined;
        try {
            return JSON.parse(crudo.toString('utf8'));
        }
        catch {
            return undefined;
        }
    }
    // POST /ordenes
    app.post(`${BASE_PAGOS}/ordenes`, async (request, reply) => {
        const quien = principal(request);
        if (quien === undefined)
            return reply.code(401).send();
        const clave = request.headers[CABECERA_IDEMPOTENCIA];
        if (typeof clave !== 'string')
            throw pagosError.cabeceraRequerida('Idempotency-Key');
        const solicitud = validarSolicitudOrden(leerJson(request));
        if (solicitud === undefined)
            return respuestaValidacion(request, reply);
        if (!RE_IDEMPOTENCY_KEY.test(clave)) {
            throw pagosError.payloadInvalido('Idempotency-Key invalida (8 a 64 caracteres: A-Z a-z 0-9 . _ : -)');
        }
        const r = await servicio.crearOrden(quien.usuario, clave, solicitud.institucion, solicitud.concepto, solicitud.monto, solicitud.moneda);
        return reply.code(r.creada ? 201 : 200).type('application/json; charset=utf-8').send(ordenDto(r.orden));
    });
    // GET /ordenes/:id
    app.get(`${BASE_PAGOS}/ordenes/:id`, async (request, reply) => {
        const quien = principal(request);
        if (quien === undefined)
            return reply.code(401).send();
        const { id } = request.params;
        if (!RE_UUID.test(id))
            return respuestaValidacion(request, reply);
        const orden = await servicio.obtenerOrden(id);
        if (orden === undefined || !puedeVer(quien, orden.pagadorRef))
            throw pagosError.ordenNoEncontrada();
        return ordenDto(orden);
    });
    // GET /ordenes/:id/documento
    app.get(`${BASE_PAGOS}/ordenes/:id/documento`, async (request, reply) => {
        const quien = principal(request);
        if (quien === undefined)
            return reply.code(401).send();
        const { id } = request.params;
        if (!RE_UUID.test(id))
            return respuestaValidacion(request, reply);
        const orden = await servicio.obtenerOrden(id);
        if (orden === undefined || !puedeVer(quien, orden.pagadorRef))
            throw pagosError.ordenNoEncontrada();
        const doc = await servicio.documento(orden);
        const tipo = orden.estado === 'ACREDITADA' ? 'CONFIRMACION' : 'ESTADO';
        return {
            numero: doc.numero,
            tipo,
            aviso: 'DOCUMENTO DEMO SINTETICO - SIN VALOR FISCAL',
            estado: doc.estado,
            texto: doc.texto,
            sha256: doc.sha256,
        };
    });
    // GET /conciliacion?desde=&hasta=
    app.get(`${BASE_PAGOS}/conciliacion`, async (request, reply) => {
        const quien = principal(request);
        if (quien === undefined)
            return reply.code(401).send();
        const q = request.query;
        const desde = q['desde'];
        const hasta = q['hasta'];
        if (typeof desde !== 'string' || !esFechaValida(desde) || typeof hasta !== 'string' || !esFechaValida(hasta)) {
            return respuestaValidacion(request, reply);
        }
        if (!puedeAdministrar(quien))
            return reply.code(403).send();
        if (desde > hasta)
            throw pagosError.payloadInvalido('desde no puede ser posterior a hasta');
        const r = await servicio.conciliacion(desde, hasta);
        return reply.type('application/json; charset=utf-8').send(conciliacionJson(r));
    });
    // GET /sandbox/operaciones
    app.get(`${BASE_PAGOS}/sandbox/operaciones`, async (request, reply) => {
        const quien = principal(request);
        if (quien === undefined)
            return reply.code(401).send();
        if (!puedeAdministrar(quien))
            return reply.code(403).send();
        exigirInstitucion(quien);
        const filas = await servicio.operacionesSandbox(quien.institucionId);
        return {
            operaciones: filas.map((o) => ({
                id: o.id,
                referencia: o.referencia,
                montoCentavos: aCentavos(o.monto),
                moneda: o.moneda,
                estado: estadoUi(o.estado),
            })),
        };
    });
    // GET /sandbox/asientos
    app.get(`${BASE_PAGOS}/sandbox/asientos`, async (request, reply) => {
        const quien = principal(request);
        if (quien === undefined)
            return reply.code(401).send();
        if (!puedeAdministrar(quien))
            return reply.code(403).send();
        exigirInstitucion(quien);
        const filas = await servicio.asientosSandbox(quien.institucionId);
        return { asientos: filas.map((a) => ({ referencia: a.referencia, montoCentavos: aCentavos(a.monto) })) };
    });
    // POST /webhooks/sandbox: sin sesion; la autenticidad es la firma HMAC del cuerpo crudo.
    app.post(`${BASE_PAGOS}/webhooks/sandbox`, async (request, reply) => {
        if (webhook.secreto === undefined || webhook.secreto.trim() === '')
            throw pagosError.webhookNoConfigurado();
        const timestamp = parsearTimestamp(cabeceraTexto(request, CABECERA_TIMESTAMP));
        if (timestamp === null)
            throw pagosError.firmaInvalida();
        const cuerpo = request.body;
        if (!Buffer.isBuffer(cuerpo))
            throw pagosError.payloadInvalido('JSON del evento invalido');
        const ahora = Math.floor(reloj().getTime() / 1000);
        const firma = cabeceraTexto(request, CABECERA_FIRMA);
        if (!verificarWebhook(webhook.secreto, timestamp, cuerpo, firma, ahora, webhook.toleranciaSegundos ?? 300)) {
            throw pagosError.firmaInvalida();
        }
        const crudo = parsearEvento(cuerpo);
        if (crudo === null)
            throw pagosError.payloadInvalido('JSON del evento invalido');
        const error = errorDeValidacionEvento(crudo);
        if (error !== null)
            throw pagosError.payloadInvalido(error);
        const evento = crudo;
        const sha = createHash('sha256').update(cuerpo).digest('hex');
        const resultado = await servicio.procesarWebhook(evento, sha);
        return reply.code(estadoWebhookHttp(resultado)).send({ resultado, eventId: evento.eventId });
    });
};
function cabeceraTexto(request, nombre) {
    const valor = request.headers[nombre];
    return typeof valor === 'string' ? valor : undefined;
}
function esFechaValida(texto) {
    if (!RE_FECHA.test(texto))
        return false;
    const d = new Date(`${texto}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}
export default pagosPlugin;
/** Ruta sin query string: Spring la reporta como instance (ProblemDetail) y path (error por defecto). */
function rutaDe(request) {
    const corte = request.url.indexOf('?');
    return corte >= 0 ? request.url.slice(0, corte) : request.url;
}
/** 400 sin codigo de negocio: cuerpo por defecto de Spring Boot (application/json), como en Java. */
function respuestaValidacion(request, reply) {
    return reply.code(400).type('application/json').send({
        timestamp: new Date().toISOString(), status: 400, error: 'Bad Request', path: rutaDe(request),
    });
}
//# sourceMappingURL=index.js.map