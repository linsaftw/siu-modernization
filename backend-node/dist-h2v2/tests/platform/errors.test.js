import { describe, expect, it } from 'vitest';
import { AppError, errorToResponse, toProblemDetail } from '../../src/platform/http/errors.js';
import { buildServer, HEALTH_PATH } from '../../src/platform/http/server.js';
import { testConfig } from '../helpers/config.js';
describe('errorToResponse', () => {
    it('AppError produce { codigo, mensaje } y el status indicado', () => {
        const res = errorToResponse(new AppError(409, 'CUPO_AGOTADO', 'Sin cupo disponible'));
        expect(res.statusCode).toBe(409);
        expect(res.body).toEqual({ codigo: 'CUPO_AGOTADO', mensaje: 'Sin cupo disponible' });
        expect(res.headers).toEqual({});
    });
    it('AppError con retryAfterSeconds agrega Retry-After', () => {
        const res = errorToResponse(new AppError(429, 'DEMASIADOS_INTENTOS', 'Espere', { retryAfterSeconds: 30 }));
        expect(res.statusCode).toBe(429);
        expect(res.headers).toEqual({ 'retry-after': '30' });
    });
    it('error desconocido responde 500 generico sin filtrar el mensaje interno', () => {
        const res = errorToResponse(new Error('SELECT * FROM usuarios WHERE dni=12345678 fallo'));
        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' });
        expect(JSON.stringify(res.body)).not.toContain('12345678');
    });
    it('error 4xx de Fastify (statusCode) usa el codigo estable de su status', () => {
        const res = errorToResponse(Object.assign(new Error('Body too large'), { statusCode: 413 }));
        expect(res.statusCode).toBe(413);
        expect(res.body?.codigo).toBe('PAYLOAD_DEMASIADO_GRANDE');
    });
    it('toProblemDetail produce la forma RFC 9457 usada por los handlers ProblemDetail', () => {
        expect(toProblemDetail(422, 'Regla de negocio', 'Correlativa pendiente')).toEqual({
            type: 'about:blank',
            title: 'Regla de negocio',
            status: 422,
            detail: 'Correlativa pendiente',
        });
    });
});
describe('servidor HTTP de la plataforma', () => {
    it('health responde 200 con estado ok', async () => {
        const app = buildServer({ config: testConfig(), logging: false });
        const res = await app.inject({ method: 'GET', url: HEALTH_PATH });
        expect(res.statusCode).toBe(200);
        expect(res.json()).toEqual({ estado: 'ok', servicio: 'siu-backend-node' });
        await app.close();
    });
    it('ruta inexistente sin sesion responde 401 vacio, como el oraculo', async () => {
        const app = buildServer({ config: testConfig(), logging: false });
        const res = await app.inject({ method: 'GET', url: '/no-existe' });
        // Oraculo Java (curl sin sesion): 401, sin Content-Type y sin cuerpo.
        expect(res.statusCode).toBe(401);
        expect(res.headers['content-type']).toBeUndefined();
        expect(res.body).toBe('');
        await app.close();
    });
    it('AppError lanzado en una ruta llega como JSON con Retry-After', async () => {
        const app = buildServer({ config: testConfig(), logging: false });
        app.get('/__test/error', async () => {
            throw new AppError(429, 'DEMASIADOS_INTENTOS', 'Espere antes de reintentar', { retryAfterSeconds: 12 });
        });
        const res = await app.inject({ method: 'GET', url: '/__test/error' });
        expect(res.statusCode).toBe(429);
        expect(res.headers['retry-after']).toBe('12');
        expect(res.json()).toEqual({ codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Espere antes de reintentar' });
        await app.close();
    });
    it('excepcion no controlada no expone stack ni mensaje interno', async () => {
        const app = buildServer({ config: testConfig(), logging: false });
        app.get('/__test/boom', async () => {
            throw new Error('detalle interno secreto');
        });
        const res = await app.inject({ method: 'GET', url: '/__test/boom' });
        expect(res.statusCode).toBe(500);
        expect(res.body).not.toContain('detalle interno secreto');
        expect(res.json()).toEqual({ codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' });
        await app.close();
    });
});
//# sourceMappingURL=errors.test.js.map