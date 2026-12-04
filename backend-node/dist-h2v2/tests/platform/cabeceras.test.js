import { describe, expect, it } from 'vitest';
import { CABECERAS_SEGURIDAD_ORACULO, contentTypeOraculo, WWW_AUTHENTICATE_ORACULO, } from '../../src/platform/http/cabeceras.js';
import { buildServer, HEALTH_PATH } from '../../src/platform/http/server.js';
import { CABECERA_WWW_AUTHENTICATE } from '../../src/modules/compat/auth/basic.js';
import { testConfig } from '../helpers/config.js';
import { AlmacenSesiones } from '../../src/platform/auth/sesion.js';
const CACHE_ORACULO = 'no-cache, no-store, max-age=0, must-revalidate';
describe('contentTypeOraculo', () => {
    it('quita el charset de JSON y problem+json, como el oraculo Java', () => {
        expect(contentTypeOraculo('application/json; charset=utf-8')).toBe('application/json');
        expect(contentTypeOraculo('application/problem+json; charset=utf-8')).toBe('application/problem+json');
    });
    it('deja intactos los demas tipos', () => {
        expect(contentTypeOraculo('text/html; charset=utf-8')).toBe('text/html; charset=utf-8');
        expect(contentTypeOraculo('application/json')).toBe('application/json');
        expect(contentTypeOraculo('image/png')).toBe('image/png');
    });
});
describe('cabeceras del oraculo en platform/http', () => {
    it('health 200 lleva las cabeceras de seguridad de Spring Security', async () => {
        const app = buildServer({ config: testConfig(), logging: false });
        const res = await app.inject({ method: 'GET', url: HEALTH_PATH });
        expect(res.statusCode).toBe(200);
        expect(res.headers['cache-control']).toBe(CACHE_ORACULO);
        expect(res.headers.pragma).toBe('no-cache');
        expect(res.headers.expires).toBe('0');
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['x-frame-options']).toBe('DENY');
        expect(res.headers['x-xss-protection']).toBe('0');
        expect(res.headers['content-type']).toBe('application/json');
        await app.close();
    });
    it('404 de Node sin cabeceras extra, Content-Type sin charset', async () => {
        // Con sesion: sin sesion el oraculo responde 401 vacio (ver arranque.test.ts).
        const sesiones = new AlmacenSesiones();
        const app = buildServer({ config: testConfig(), logging: false, sesiones });
        const registro = sesiones.autenticar(undefined, { id: 1, institucionId: 10, usuario: 'alumno.a', rol: 'ALUMNO', institucionCodigo: 'INST-SINT-A' }, 'csrf-sintetico');
        const res = await app.inject({ method: 'GET', url: '/no-existe', headers: { cookie: `JSESSIONID=${registro.id}` } });
        expect(res.statusCode).toBe(404);
        expect(res.headers['cache-control']).toBe(CACHE_ORACULO);
        expect(res.headers['content-type']).toBe('application/json');
        await app.close();
    });
    it('cualquier 401 lleva www-authenticate del oraculo, sobreescribiendo el del modulo', async () => {
        const app = buildServer({ config: testConfig(), logging: false });
        app.get('/api/demo/v1/prueba-401', async (_request, reply) => {
            reply.header('www-authenticate', 'Basic realm="otro"');
            return reply.code(401).send();
        });
        const res = await app.inject({ method: 'GET', url: '/api/demo/v1/prueba-401' });
        expect(res.statusCode).toBe(401);
        expect(res.headers['www-authenticate']).toBe(WWW_AUTHENTICATE_ORACULO);
        expect(res.headers['cache-control']).toBe(CACHE_ORACULO);
        await app.close();
    });
    it('respuesta sin cuerpo no lleva Content-Type, como el oraculo', async () => {
        const app = buildServer({ config: testConfig(), logging: false });
        app.get('/api/demo/v1/prueba-vacia', async (_request, reply) => reply.code(401).send());
        const res = await app.inject({ method: 'GET', url: '/api/demo/v1/prueba-vacia' });
        expect(res.statusCode).toBe(401);
        expect(res.body).toBe('');
        expect(res.headers['content-type']).toBeUndefined();
        await app.close();
    });
    it('respuestas 200 no reciben www-authenticate', async () => {
        const app = buildServer({ config: testConfig(), logging: false });
        const res = await app.inject({ method: 'GET', url: HEALTH_PATH });
        expect(res.headers['www-authenticate']).toBeUndefined();
        await app.close();
    });
    it('la constante de compat coincide con el realm del oraculo', () => {
        expect(CABECERA_WWW_AUTHENTICATE).toBe(WWW_AUTHENTICATE_ORACULO);
    });
    it('el mapa de cabeceras cubre exactamente las seis del oraculo', () => {
        expect(Object.keys(CABECERAS_SEGURIDAD_ORACULO).sort()).toEqual(['cache-control', 'expires', 'pragma', 'x-content-type-options', 'x-frame-options', 'x-xss-protection']);
    });
});
//# sourceMappingURL=cabeceras.test.js.map