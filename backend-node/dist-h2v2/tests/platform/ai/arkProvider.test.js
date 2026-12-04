import { afterEach, describe, expect, it } from 'vitest';
import { ArkAiProvider, endpointChatArk, parsearRetryAfter } from '../../../src/platform/ai/arkProvider.js';
import { configArkDesdeEntorno } from '../../../src/platform/ai/arkProvider.js';
import { ErrorIA } from '../../../src/platform/ai/tipos.js';
import { responderJson, responderSse, respuestaCompletion, servidorFalso } from './servidorFalso.js';
const CLAVE = 'ark_test_clave_sintetica_0001';
const pedido = { messages: [{ role: 'user', content: 'hola' }], model: 'lite' };
let servidor;
afterEach(async () => {
    await servidor?.cerrar();
    servidor = undefined;
});
function cfg(url, extra = {}) {
    return { baseUrl: url, apiKey: CLAVE, model: 'flash', timeoutMs: 2000, maxConcurrency: 4, maxRetries: 0, ...extra };
}
const sinEspera = { reintentoBaseMs: 1, aleatorio: () => 0 };
describe('endpoint y configuracion', () => {
    it('normaliza origen, origen con /v1 y exige https fuera de loopback', () => {
        expect(endpointChatArk('https://ai.arkflame.com')).toBe('https://ai.arkflame.com/v1/chat/completions');
        expect(endpointChatArk('https://ai.arkflame.com/v1/')).toBe('https://ai.arkflame.com/v1/chat/completions');
        expect(endpointChatArk('http://127.0.0.1:9/')).toBe('http://127.0.0.1:9/v1/chat/completions');
        expect(() => endpointChatArk('http://ai.arkflame.com')).toThrowError(ErrorIA);
        expect(() => endpointChatArk('no es url')).toThrowError(ErrorIA);
    });
    it('Retry-After acepta segundos y fecha HTTP', () => {
        expect(parsearRetryAfter('3')).toBe(3000);
        expect(parsearRetryAfter(null)).toBeUndefined();
        expect(parsearRetryAfter('basura')).toBeUndefined();
        const ahora = Date.parse('2026-12-04T00:00:00Z');
        expect(parsearRetryAfter('Fri, 04 Dec 2026 00:00:02 GMT', ahora)).toBe(2000);
    });
    it('configuracion por entorno: clave obligatoria y errores que nombran la variable, no el valor', () => {
        expect(() => configArkDesdeEntorno({})).toThrow(/ARK_AI_API_KEY/);
        expect(() => configArkDesdeEntorno({ ARK_AI_API_KEY: CLAVE, ARK_AI_MAX_CONCURRENCY: '0' })).toThrow(/ARK_AI_MAX_CONCURRENCY/);
        const c = configArkDesdeEntorno({ ARK_AI_API_KEY: CLAVE, ARK_AI_MODEL: 'pro' });
        expect(c).toMatchObject({ baseUrl: 'https://ai.arkflame.com', model: 'pro', timeoutMs: 60000, maxConcurrency: 4, maxRetries: 2 });
    });
});
describe('ArkAiProvider.complete', () => {
    it('envia Bearer, modelo publico y cuerpo sin store ni n', async () => {
        servidor = await servidorFalso((_q, res) => responderJson(res, 200, respuestaCompletion('listo')));
        const prov = new ArkAiProvider(cfg(servidor.url), sinEspera);
        const r = await prov.complete({ ...pedido, jsonMode: true, temperature: 0 });
        expect(r).toEqual({ text: 'listo', model: 'lite', finishReason: 'stop' });
        const reg = servidor.registros[0];
        expect(reg.url).toBe('/v1/chat/completions');
        expect(reg.headers['authorization']).toBe(`Bearer ${CLAVE}`);
        expect(reg.cuerpo).toMatchObject({ model: 'lite', response_format: { type: 'json_object' }, temperature: 0 });
        expect(reg.cuerpo).not.toHaveProperty('store');
        expect(reg.cuerpo).not.toHaveProperty('n');
        expect(reg.cuerpo).not.toHaveProperty('stream');
    });
    it('rechaza modelos fuera de lite|flash|pro antes de tocar la red', async () => {
        servidor = await servidorFalso((_q, res) => responderJson(res, 200, respuestaCompletion('x')));
        const prov = new ArkAiProvider(cfg(servidor.url), sinEspera);
        await expect(prov.complete({ ...pedido, model: 'gpt-5' })).rejects.toMatchObject({ codigo: 'bad_request' });
        expect(servidor.registros).toHaveLength(0);
    });
    it('429 con Retry-After: espera el valor del servidor y reintenta', async () => {
        servidor = await servidorFalso((_q, res, n) => {
            if (n === 1)
                responderJson(res, 429, { error: { message: 'busy' } }, { 'retry-after': '1' });
            else
                responderJson(res, 200, respuestaCompletion('tras espera'));
        });
        const prov = new ArkAiProvider(cfg(servidor.url, { maxRetries: 1 }), sinEspera);
        const t0 = Date.now();
        const r = await prov.complete(pedido);
        expect(r.text).toBe('tras espera');
        expect(servidor.registros).toHaveLength(2);
        expect(Date.now() - t0).toBeGreaterThanOrEqual(950);
    });
    it('429 con Retry-After mayor que el tope no reintenta', async () => {
        servidor = await servidorFalso((_q, res) => responderJson(res, 429, { error: { message: 'busy' } }, { 'retry-after': '3600' }));
        const prov = new ArkAiProvider(cfg(servidor.url, { maxRetries: 3 }), { ...sinEspera, esperaMaximaMs: 1000 });
        await expect(prov.complete(pedido)).rejects.toMatchObject({ codigo: 'rate_limit', status: 429 });
        expect(servidor.registros).toHaveLength(1);
    });
    it('400 y 401 no se reintentan; el mensaje no contiene la clave', async () => {
        servidor = await servidorFalso((_q, res) => responderJson(res, 401, { error: { message: `bad key ${CLAVE}` } }));
        const prov = new ArkAiProvider(cfg(servidor.url, { maxRetries: 3 }), sinEspera);
        const err = await prov.complete(pedido).catch((e) => e);
        expect(err).toMatchObject({ codigo: 'auth', status: 401, reintentable: false });
        expect(err.message).not.toContain(CLAVE);
        expect(servidor.registros).toHaveLength(1);
    });
    it('500 reintenta con backoff hasta agotar maxRetries', async () => {
        servidor = await servidorFalso((_q, res) => responderJson(res, 500, { error: { message: 'boom' } }));
        const prov = new ArkAiProvider(cfg(servidor.url, { maxRetries: 2 }), sinEspera);
        await expect(prov.complete(pedido)).rejects.toMatchObject({ codigo: 'server', status: 500 });
        expect(servidor.registros).toHaveLength(3);
    });
    it('timeout: el servidor no responde y el error es timeout', async () => {
        servidor = await servidorFalso(() => undefined);
        const prov = new ArkAiProvider(cfg(servidor.url, { timeoutMs: 80 }), sinEspera);
        await expect(prov.complete(pedido)).rejects.toMatchObject({ codigo: 'timeout' });
    });
    it('cancelacion previa: no sale a la red', async () => {
        servidor = await servidorFalso((_q, res) => responderJson(res, 200, respuestaCompletion('x')));
        const prov = new ArkAiProvider(cfg(servidor.url), sinEspera);
        const ctrl = new AbortController();
        ctrl.abort();
        await expect(prov.complete({ ...pedido, signal: ctrl.signal })).rejects.toBeDefined();
        expect(servidor.registros).toHaveLength(0);
    });
});
describe('ArkAiProvider.stream', () => {
    it('emite deltas en orden y termina con [DONE]', async () => {
        servidor = await servidorFalso((_q, res) => responderSse(res, ['Hola', ', ', 'mundo']));
        const prov = new ArkAiProvider(cfg(servidor.url), sinEspera);
        const partes = [];
        for await (const d of prov.stream(pedido))
            partes.push(d);
        expect(partes.join('')).toBe('Hola, mundo');
        expect(servidor.registros[0].cuerpo).toMatchObject({ stream: true, model: 'lite' });
    });
    it('corte sin [DONE] tras texto emitido es error de red, sin reintento silencioso', async () => {
        servidor = await servidorFalso((_q, res) => responderSse(res, ['parcial'], false));
        const prov = new ArkAiProvider(cfg(servidor.url, { maxRetries: 2 }), sinEspera);
        const partes = [];
        const consumir = async () => {
            for await (const d of prov.stream(pedido))
                partes.push(d);
        };
        await expect(consumir()).rejects.toMatchObject({ codigo: 'network' });
        expect(partes).toEqual(['parcial']);
        expect(servidor.registros).toHaveLength(1);
    });
    it('error en 429 antes del primer delta se reintenta y luego fluye el stream', async () => {
        servidor = await servidorFalso((_q, res, n) => {
            if (n === 1)
                responderJson(res, 429, { error: { message: 'busy' } }, { 'retry-after': '0' });
            else
                responderSse(res, ['ok']);
        });
        const prov = new ArkAiProvider(cfg(servidor.url, { maxRetries: 1 }), sinEspera);
        const partes = [];
        for await (const d of prov.stream(pedido))
            partes.push(d);
        expect(partes).toEqual(['ok']);
        expect(servidor.registros).toHaveLength(2);
    });
    it('cancelacion a mitad de stream corta la peticion y lanza cancelled', async () => {
        servidor = await servidorFalso((_q, res) => {
            res.writeHead(200, { 'content-type': 'text/event-stream' });
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'a' } }] })}\n\n`);
            // sin fin: el cliente debe cancelar
        });
        const prov = new ArkAiProvider(cfg(servidor.url, { timeoutMs: 5000 }), sinEspera);
        const ctrl = new AbortController();
        const it = prov.stream({ ...pedido, signal: ctrl.signal })[Symbol.asyncIterator]();
        expect(await it.next()).toEqual({ value: 'a', done: false });
        ctrl.abort();
        await expect(it.next()).rejects.toMatchObject({ codigo: 'cancelled' });
    });
});
describe('ArkAiProvider concurrencia', () => {
    it('nunca mas de maxConcurrency peticiones simultaneas en el servidor', async () => {
        servidor = await servidorFalso(async (_q, res) => {
            await new Promise((r) => setTimeout(r, 60));
            responderJson(res, 200, respuestaCompletion('ok'));
        });
        const prov = new ArkAiProvider(cfg(servidor.url, { maxConcurrency: 2 }), sinEspera);
        const resultados = await Promise.all(Array.from({ length: 6 }, () => prov.complete(pedido)));
        expect(resultados.every((r) => r.text === 'ok')).toBe(true);
        expect(servidor.registros).toHaveLength(6);
        expect(servidor.maxActivos()).toBeLessThanOrEqual(2);
        expect(prov.concurrencia).toEqual({ ocupados: 0, pendientes: 0 });
    });
});
//# sourceMappingURL=arkProvider.test.js.map