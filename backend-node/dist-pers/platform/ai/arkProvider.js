import { redactar } from '../redaccion.js';
import { Semaforo } from './cola.js';
import { ErrorIA } from './tipos.js';
import { verificarDestinoResuelto } from '../../modules/knowledge/ingesta/ssrf.js';
/** Nombres publicos que acepta el ingreso ARK /v1/chat/completions. */
export const MODELOS_ARK = ['lite', 'flash', 'pro'];
const ESTADOS_SERVIDOR = new Set([500, 502, 503, 504]);
const LIMITE_MENSAJE = 200;
/**
 * Normaliza la base a la URL de chat completions. Exige https; http solo en loopback (tests locales).
 */
export function endpointChatArk(baseUrl) {
    let url;
    try {
        url = new URL(baseUrl);
    }
    catch {
        throw new ErrorIA({ codigo: 'config', mensaje: 'ARK_AI_BASE_URL no es una URL valida' });
    }
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
        throw new ErrorIA({ codigo: 'config', mensaje: 'ARK_AI_BASE_URL debe ser https (http solo en loopback)' });
    }
    let ruta = url.pathname.replace(/\/+$/, '');
    if (!ruta.endsWith('/v1'))
        ruta += '/v1';
    url.pathname = `${ruta}/chat/completions`;
    url.search = '';
    url.hash = '';
    return url.toString();
}
/** Retry-After: segundos enteros o fecha HTTP. Devuelve ms o undefined si no es interpretable. */
export function parsearRetryAfter(valor, ahora = Date.now()) {
    if (valor === null)
        return undefined;
    const v = valor.trim();
    if (v === '')
        return undefined;
    if (/^\d+$/.test(v))
        return Number(v) * 1000;
    const fecha = Date.parse(v);
    if (Number.isNaN(fecha))
        return undefined;
    return Math.max(0, fecha - ahora);
}
function sanitizarMensaje(texto, apiKey) {
    const sinClave = apiKey.length > 0 ? texto.split(apiKey).join('[REDACTED]') : texto;
    return redactar(sinClave).replace(/\s+/g, ' ').slice(0, LIMITE_MENSAJE);
}
function esperar(ms, signal) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(new ErrorIA({ codigo: 'cancelled', mensaje: 'peticion cancelada por el llamador' }));
            return;
        }
        const alAbortar = () => {
            clearTimeout(timer);
            reject(new ErrorIA({ codigo: 'cancelled', mensaje: 'peticion cancelada por el llamador' }));
        };
        const timer = setTimeout(() => {
            signal?.removeEventListener('abort', alAbortar);
            resolve();
        }, ms);
        signal?.addEventListener('abort', alAbortar, { once: true });
    });
}
/** Plazo de una peticion: se arma al iniciar y, en streams, se rearma con cada chunk (timeout de inactividad). */
class Plazo {
    ms;
    ctrl = new AbortController();
    timer;
    constructor(ms) {
        this.ms = ms;
        this.armar();
    }
    reiniciar() {
        if (!this.ctrl.signal.aborted)
            this.armar();
    }
    parar() {
        if (this.timer !== undefined)
            clearTimeout(this.timer);
        this.timer = undefined;
    }
    armar() {
        this.parar();
        this.timer = setTimeout(() => this.ctrl.abort(new DOMException('plazo agotado', 'TimeoutError')), this.ms);
    }
}
function combinar(caller, plazo) {
    return caller ? AbortSignal.any([caller, plazo]) : plazo;
}
/**
 * Cliente ARK AI sobre fetch nativo. Contratos (ver docs/adr/0018-ark-ai-provider.md):
 * POST {base}/v1/chat/completions, Authorization: Bearer <key>, modelos lite|flash|pro, stream SSE con [DONE].
 * Nunca se envia `store`, `n` ni campos fuera de la lista; la clave nunca entra en logs ni en mensajes.
 */
export class ArkAiProvider {
    cfg;
    name = 'ark-ai';
    endpoint;
    semaforo;
    fetchImpl;
    auditar;
    verificarDestino;
    reintentoBaseMs;
    esperaMaximaMs;
    aleatorio;
    constructor(cfg, opciones = {}) {
        this.cfg = cfg;
        if (cfg.apiKey.trim() === '')
            throw new ErrorIA({ codigo: 'config', mensaje: 'ARK_AI_API_KEY vacia' });
        if (!MODELOS_ARK.includes(cfg.model)) {
            throw new ErrorIA({ codigo: 'config', mensaje: 'ARK_AI_MODEL debe ser lite, flash o pro' });
        }
        this.endpoint = endpointChatArk(cfg.baseUrl);
        this.semaforo = new Semaforo(cfg.maxConcurrency);
        this.fetchImpl = opciones.fetchImpl ?? fetch;
        const url = new URL(this.endpoint);
        const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
        this.verificarDestino = opciones.verificarDestino ?? (opciones.fetchImpl !== undefined || loopback ? async () => { } : verificarDestinoResuelto);
        this.reintentoBaseMs = opciones.reintentoBaseMs ?? 500;
        this.esperaMaximaMs = opciones.esperaMaximaMs ?? 30_000;
        this.aleatorio = opciones.aleatorio ?? Math.random;
        this.auditar = opciones.auditar ?? (() => { });
    }
    emitir(req, metodo, inicio, error) {
        try {
            this.auditar({
                metodo,
                modelo: this.modeloDe(req),
                resultado: error === undefined ? 'ok' : 'error',
                ...(error === undefined ? {} : { codigoError: error instanceof ErrorIA ? error.codigo : 'desconocido' }),
                duracionMs: Math.round(performance.now() - inicio),
                caracteresPrompt: req.messages.reduce((n, m) => n + m.content.length, 0),
            });
        }
        catch {
            // la auditoria nunca rompe la llamada
        }
    }
    /** Concurrencia en uso y en espera, para observabilidad sin exponer datos sensibles. */
    get concurrencia() {
        return { ocupados: this.semaforo.ocupados, pendientes: this.semaforo.pendientes };
    }
    async complete(req) {
        const inicio = performance.now();
        try {
            const r = await this.completarInterno(req);
            this.emitir(req, 'complete', inicio, undefined);
            return r;
        }
        catch (e) {
            this.emitir(req, 'complete', inicio, e);
            throw e;
        }
    }
    async *stream(req) {
        const inicio = performance.now();
        let error;
        try {
            yield* this.streamInterno(req);
        }
        catch (e) {
            error = e;
            throw e;
        }
        finally {
            this.emitir(req, 'stream', inicio, error);
        }
    }
    async completarInterno(req) {
        const model = this.modeloDe(req);
        const cuerpo = JSON.stringify(this.cuerpo(req, model, false));
        for (let intento = 0;; intento++) {
            const liberar = await this.semaforo.adquirir(req.signal);
            let fallo;
            const plazo = new Plazo(this.cfg.timeoutMs);
            try {
                const res = await this.enviar(cuerpo, false, combinar(req.signal, plazo.ctrl.signal));
                const json = await res.json();
                return { text: extraerTextoCompleto(json, this.cfg.apiKey), model, finishReason: extraerFinish(json) };
            }
            catch (e) {
                fallo = this.normalizar(e, req.signal);
            }
            finally {
                plazo.parar();
                liberar();
            }
            await this.decidirReintento(fallo, intento, req.signal);
        }
    }
    async *streamInterno(req) {
        const model = this.modeloDe(req);
        const cuerpo = JSON.stringify(this.cuerpo(req, model, true));
        const liberar = await this.semaforo.adquirir(req.signal);
        try {
            for (let intento = 0;; intento++) {
                let emitio = false;
                const plazo = new Plazo(this.cfg.timeoutMs);
                try {
                    const res = await this.enviar(cuerpo, true, combinar(req.signal, plazo.ctrl.signal));
                    for await (const delta of this.leerSse(res, () => plazo.reiniciar())) {
                        emitio = true;
                        yield delta;
                    }
                    return;
                }
                catch (e) {
                    const err = this.normalizar(e, req.signal);
                    // Reintentar solo si no salio texto al llamador: no se duplican tokens ya entregados.
                    if (emitio)
                        throw err;
                    plazo.parar();
                    await this.decidirReintento(err, intento, req.signal);
                }
                finally {
                    plazo.parar();
                }
            }
        }
        finally {
            liberar();
        }
    }
    modeloDe(req) {
        const m = req.model ?? this.cfg.model;
        if (!MODELOS_ARK.includes(m)) {
            throw new ErrorIA({ codigo: 'bad_request', mensaje: 'modelo no valido: use lite, flash o pro' });
        }
        if (req.messages.length === 0)
            throw new ErrorIA({ codigo: 'bad_request', mensaje: 'messages vacio' });
        return m;
    }
    cuerpo(req, model, stream) {
        const messages = req.messages.map((m) => ({ role: m.role, content: m.content }));
        const cuerpo = { model, messages };
        if (stream)
            cuerpo['stream'] = true;
        if (req.temperature !== undefined)
            cuerpo['temperature'] = req.temperature;
        if (req.maxTokens !== undefined)
            cuerpo['max_tokens'] = req.maxTokens;
        if (req.jsonMode === true)
            cuerpo['response_format'] = { type: 'json_object' };
        return cuerpo;
    }
    async enviar(cuerpo, stream, signal) {
        try {
            await this.verificarDestino(new URL(this.endpoint));
        }
        catch {
            throw new ErrorIA({ codigo: 'config', mensaje: 'destino ARK rechazado: resuelve a direccion privada o no resuelve' });
        }
        const res = await this.fetchImpl(this.endpoint, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${this.cfg.apiKey}`,
                'Content-Type': 'application/json',
                Accept: stream ? 'text/event-stream' : 'application/json',
            },
            body: cuerpo,
            signal,
            redirect: 'error',
        });
        if (res.ok)
            return res;
        throw await this.errorHttp(res);
    }
    async errorHttp(res) {
        const texto = await res.text().catch(() => '');
        let mensajeProveedor = res.statusText || `HTTP ${res.status}`;
        try {
            const json = JSON.parse(texto);
            if (typeof json.error?.message === 'string')
                mensajeProveedor = json.error.message;
        }
        catch {
            // cuerpo no JSON: se usa el statusText
        }
        const mensaje = `ARK HTTP ${res.status}: ${sanitizarMensaje(mensajeProveedor, this.cfg.apiKey)}`;
        const status = res.status;
        if (status === 429) {
            return new ErrorIA({
                codigo: 'rate_limit',
                mensaje,
                status,
                reintentable: true,
                retryAfterMs: parsearRetryAfter(res.headers.get('retry-after')),
            });
        }
        if (ESTADOS_SERVIDOR.has(status) || (status >= 500 && status <= 599)) {
            return new ErrorIA({ codigo: 'server', mensaje, status, reintentable: true });
        }
        if (status === 401 || status === 403)
            return new ErrorIA({ codigo: 'auth', mensaje, status });
        if (status === 402)
            return new ErrorIA({ codigo: 'payment', mensaje, status });
        if (status === 400 || status === 413)
            return new ErrorIA({ codigo: 'bad_request', mensaje, status });
        return new ErrorIA({ codigo: 'provider', mensaje, status });
    }
    normalizar(e, callerSignal) {
        if (e instanceof ErrorIA)
            return e;
        if (callerSignal?.aborted)
            return new ErrorIA({ codigo: 'cancelled', mensaje: 'peticion cancelada por el llamador' });
        const nombre = e instanceof Error ? e.name : '';
        if (nombre === 'TimeoutError' || nombre === 'AbortError') {
            return new ErrorIA({ codigo: 'timeout', mensaje: 'ARK no respondio dentro del plazo', reintentable: true });
        }
        const detalle = e instanceof Error ? sanitizarMensaje(e.message, this.cfg.apiKey) : 'error desconocido';
        return new ErrorIA({ codigo: 'network', mensaje: `fallo de red: ${detalle}`, reintentable: true });
    }
    async decidirReintento(err, intento, signal) {
        if (!err.reintentable || intento >= this.cfg.maxRetries)
            throw err;
        let espera;
        if (err.retryAfterMs !== undefined) {
            // El servidor dijo cuando: se respeta. Si pide mas que el tope, no se reintenta.
            if (err.retryAfterMs > this.esperaMaximaMs)
                throw err;
            espera = err.retryAfterMs;
        }
        else {
            // Full jitter: uniforme en [0, min(tope, base * 2^intento)].
            const techo = Math.min(this.esperaMaximaMs, this.reintentoBaseMs * 2 ** intento);
            espera = Math.floor(this.aleatorio() * techo);
        }
        await esperar(espera, signal);
    }
    async *leerSse(res, alRecibir) {
        if (!res.body)
            throw new ErrorIA({ codigo: 'protocol', mensaje: 'respuesta de stream sin cuerpo' });
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        try {
            for (;;) {
                const { done, value } = await reader.read();
                if (done)
                    break;
                alRecibir();
                buffer += decoder.decode(value, { stream: true }).replace(/\r\n?/g, '\n');
                let corte = buffer.indexOf('\n\n');
                while (corte >= 0) {
                    const evento = buffer.slice(0, corte);
                    buffer = buffer.slice(corte + 2);
                    const datos = evento
                        .split('\n')
                        .filter((linea) => linea.startsWith('data:'))
                        .map((linea) => linea.slice(5).replace(/^ /, ''))
                        .join('\n');
                    if (datos === '[DONE]')
                        return;
                    if (datos !== '') {
                        const delta = interpretarEventoStream(datos, this.cfg.apiKey);
                        if (delta !== '')
                            yield delta;
                    }
                    corte = buffer.indexOf('\n\n');
                }
            }
        }
        finally {
            reader.cancel().catch(() => undefined);
        }
        throw new ErrorIA({ codigo: 'network', mensaje: 'stream cortado antes de [DONE]', reintentable: true });
    }
}
function interpretarEventoStream(datos, apiKey) {
    let obj;
    try {
        obj = JSON.parse(datos);
    }
    catch {
        throw new ErrorIA({ codigo: 'protocol', mensaje: 'evento SSE con JSON invalido' });
    }
    if (typeof obj !== 'object' || obj === null)
        throw new ErrorIA({ codigo: 'protocol', mensaje: 'evento SSE no es objeto' });
    const registro = obj;
    if (registro.error !== undefined) {
        const msg = typeof registro.error?.message === 'string' ? registro.error.message : 'error de stream';
        throw new ErrorIA({ codigo: 'provider', mensaje: `ARK stream error: ${sanitizarMensaje(msg, apiKey)}` });
    }
    const contenido = registro.choices?.[0]?.delta?.content;
    return typeof contenido === 'string' ? contenido : '';
}
function extraerTextoCompleto(json, apiKey) {
    const registro = json;
    const primero = Array.isArray(registro?.choices) ? registro?.choices[0] : undefined;
    if (primero === undefined)
        throw new ErrorIA({ codigo: 'protocol', mensaje: 'respuesta sin choices' });
    const contenido = primero.message?.content;
    if (contenido === null || contenido === undefined)
        return '';
    if (typeof contenido !== 'string')
        throw new ErrorIA({ codigo: 'protocol', mensaje: sanitizarMensaje('content no es texto', apiKey) });
    return contenido;
}
function extraerFinish(json) {
    const registro = json;
    const valor = Array.isArray(registro?.choices) ? registro?.choices[0]?.finish_reason : undefined;
    return typeof valor === 'string' ? valor : null;
}
/**
 * Lee la configuracion ARK desde el entorno. Falla con nombres de variable, nunca con valores.
 */
export function configArkDesdeEntorno(env) {
    const apiKey = (env['ARK_AI_API_KEY'] ?? '').trim();
    if (apiKey === '')
        throw new ErrorIA({ codigo: 'config', mensaje: 'ARK_AI_API_KEY es obligatoria con ARK_AI_PROVIDER=ark' });
    const model = (env['ARK_AI_MODEL'] ?? 'flash').trim();
    if (!MODELOS_ARK.includes(model)) {
        throw new ErrorIA({ codigo: 'config', mensaje: 'ARK_AI_MODEL debe ser lite, flash o pro' });
    }
    return {
        baseUrl: (env['ARK_AI_BASE_URL'] ?? 'https://ai.arkflame.com').trim(),
        apiKey,
        model: model,
        timeoutMs: entero(env, 'ARK_AI_TIMEOUT_MS', 60_000, 1, 600_000),
        maxConcurrency: entero(env, 'ARK_AI_MAX_CONCURRENCY', 4, 1, 256),
        maxRetries: entero(env, 'ARK_AI_MAX_RETRIES', 2, 0, 10),
    };
}
function entero(env, nombre, defecto, min, max) {
    const crudo = env[nombre];
    if (crudo === undefined || crudo.trim() === '')
        return defecto;
    const n = Number(crudo);
    if (!Number.isInteger(n) || n < min || n > max) {
        throw new ErrorIA({ codigo: 'config', mensaje: `${nombre} debe ser entero entre ${min} y ${max}` });
    }
    return n;
}
//# sourceMappingURL=arkProvider.js.map