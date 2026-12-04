import { afterEach, describe, expect, it } from 'vitest';
import { buildServer } from '../../src/platform/http/server.js';
import { testConfig } from '../helpers/config.js';
import { AlmacenSesiones } from '../../src/platform/auth/sesion.js';
const PRINCIPAL_SINTETICO = {
    id: 1,
    institucionId: 10,
    usuario: 'alumno.a',
    rol: 'ALUMNO',
    institucionCodigo: 'INST-SINT-A',
};
/** Pool falso: ninguna ruta de plataforma debe tocar la base de datos al arrancar. */
const poolFalso = {
    connect: async () => {
        throw new Error('pool falso: no hay conexion');
    },
    query: async () => ({ rows: [] }),
};
describe('arranque del servidor con modulos registrados', () => {
    let app;
    afterEach(async () => {
        await app?.close();
        app = undefined;
    });
    it('GET /api/demo/v1/acceso/csrf responde 200 con token y cookie de sesion', async () => {
        app = buildServer({ config: testConfig(), logging: false, pool: poolFalso });
        const res = await app.inject({ method: 'GET', url: '/api/demo/v1/acceso/csrf' });
        expect(res.statusCode).toBe(200);
        expect(res.json()).toEqual(expect.objectContaining({ token: expect.any(String) }));
        expect(String(res.headers['set-cookie'])).toContain('JSESSIONID=');
    });
    it('una ruta inexistente sin sesion responde 401 vacio, como el oraculo', async () => {
        app = buildServer({ config: testConfig(), logging: false, pool: poolFalso });
        const res = await app.inject({ method: 'GET', url: '/api/demo/v1/no-existe' });
        // Oraculo Java: 401, sin Content-Type y sin cuerpo (Spring Security antes del dispatch).
        expect(res.statusCode).toBe(401);
        expect(res.headers['content-type']).toBeUndefined();
        expect(res.body).toBe('');
    });
    it('una ruta inexistente con sesion responde 404 con el cuerpo Spring por defecto', async () => {
        const sesiones = new AlmacenSesiones();
        app = buildServer({ config: testConfig(), logging: false, pool: poolFalso, sesiones });
        const registro = sesiones.autenticar(undefined, PRINCIPAL_SINTETICO, 'csrf-sintetico');
        const res = await app.inject({ method: 'GET', url: '/api/demo/v1/no-existe', headers: { cookie: `JSESSIONID=${registro.id}` } });
        // Oraculo Java (curl con sesion alumno.a): 404 application/json, claves exactas de Spring.
        expect(res.statusCode).toBe(404);
        expect(res.headers['content-type']).toBe('application/json');
        expect(res.json()).toEqual({
            timestamp: expect.any(String),
            status: 404,
            error: 'Not Found',
            path: '/api/demo/v1/no-existe',
        });
    });
    it('una mutacion anonima de la API propia responde 401 vacio antes que el CSRF', async () => {
        app = buildServer({ config: testConfig(), logging: false, pool: poolFalso });
        const res = await app.inject({ method: 'POST', url: '/api/demo/v1/catalogo/nada', payload: {} });
        expect(res.statusCode).toBe(401);
        expect(res.headers['content-type']).toBeUndefined();
        expect(res.body).toBe('');
    });
    it('una mutacion con sesion y sin token CSRF responde 403 con cuerpo Spring', async () => {
        const sesiones = new AlmacenSesiones();
        app = buildServer({ config: testConfig(), logging: false, pool: poolFalso, sesiones });
        const registro = sesiones.autenticar(undefined, PRINCIPAL_SINTETICO, 'csrf-sintetico');
        const res = await app.inject({
            method: 'POST',
            url: '/api/demo/v1/catalogo/nada',
            headers: { cookie: `JSESSIONID=${registro.id}` },
            payload: {},
        });
        // Oraculo Java (curl con sesion, sin X-CSRF-TOKEN): 403 application/json con claves Spring.
        expect(res.statusCode).toBe(403);
        expect(res.headers['content-type']).toBe('application/json');
        expect(res.json()).toEqual({
            timestamp: expect.any(String),
            status: 403,
            error: 'Forbidden',
            path: '/api/demo/v1/catalogo/nada',
        });
    });
});
//# sourceMappingURL=arranque.test.js.map