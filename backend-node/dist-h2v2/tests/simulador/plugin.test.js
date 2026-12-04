/**
 * Pruebas del plugin Fastify sin base de datos: sesion, validacion, UUID y 404 con cliente vacio.
 * Las consultas reales (CRUD, bloqueo FOR UPDATE, corridas) necesitan PostgreSQL y quedan
 * fuera de esta suite sin DATABASE_URL; ver docs/node/test-map-simulador.md.
 */
import Fastify, {} from 'fastify';
import { describe, expect, it } from 'vitest';
import simuladorPlugin, { BASE_SIMULADOR } from '../../src/modules/simulador/index.js';
const UUID = '00000000-0000-0000-0000-00000000abcd';
/** Cliente sin filas: cualquier SELECT devuelve vacio y BEGIN/COMMIT son no-op. */
const poolVacio = {
    connect: async () => ({
        query: async () => ({ rows: [], rowCount: 0 }),
        release: () => undefined,
    }),
};
function resolverSesion(request) {
    return request.headers['x-sesion-test'] === 'si' ? { usuario: 'prueba' } : undefined;
}
async function construir() {
    const app = Fastify();
    await app.register(simuladorPlugin, { pool: poolVacio, resolveSesion: resolverSesion });
    await app.ready();
    return app;
}
describe('plugin simulador', () => {
    it('responde 401 vacio sin sesion', async () => {
        const app = await construir();
        try {
            const res = await app.inject({ method: 'GET', url: `${BASE_SIMULADOR}/escenarios` });
            expect(res.statusCode).toBe(401);
            // Como Java: el entry point de seguridad responde 401 vacio, sin content-type ni cuerpo.
            expect(res.headers['content-type']).toBeUndefined();
            expect(res.body).toBe('');
        }
        finally {
            await app.close();
        }
    });
    it('responde 400 con cuerpo por defecto de Spring cuando el cuerpo no cumple las validaciones', async () => {
        const app = await construir();
        try {
            const res = await app.inject({
                method: 'POST', url: `${BASE_SIMULADOR}/escenarios`,
                headers: { 'x-sesion-test': 'si' }, payload: {},
            });
            expect(res.statusCode).toBe(400);
            // Cuerpo por defecto de Spring (MethodArgumentNotValidException): application/json, sin campos.
            expect(res.headers['content-type']).toContain('application/json');
            expect(res.json()).toMatchObject({
                status: 400, error: 'Bad Request', path: `${BASE_SIMULADOR}/escenarios`,
            });
            expect(res.json()).not.toHaveProperty('campos');
        }
        finally {
            await app.close();
        }
    });
    it('responde 400 ante un UUID de ruta invalido', async () => {
        const app = await construir();
        try {
            const res = await app.inject({
                method: 'GET', url: `${BASE_SIMULADOR}/escenarios/no-uuid`, headers: { 'x-sesion-test': 'si' },
            });
            expect(res.statusCode).toBe(400);
        }
        finally {
            await app.close();
        }
    });
    it('responde 404 con el texto de Java cuando el escenario no existe', async () => {
        const app = await construir();
        try {
            const res = await app.inject({
                method: 'GET', url: `${BASE_SIMULADOR}/escenarios/${UUID}`, headers: { 'x-sesion-test': 'si' },
            });
            expect(res.statusCode).toBe(404);
            expect(res.json()).toMatchObject({ status: 404, detail: `escenario no encontrado: ${UUID}` });
        }
        finally {
            await app.close();
        }
    });
    it('lista escenarios vacio con sesion valida', async () => {
        const app = await construir();
        try {
            const res = await app.inject({
                method: 'GET', url: `${BASE_SIMULADOR}/escenarios?institucion=INST-1`, headers: { 'x-sesion-test': 'si' },
            });
            expect(res.statusCode).toBe(200);
            expect(res.json()).toEqual([]);
        }
        finally {
            await app.close();
        }
    });
});
//# sourceMappingURL=plugin.test.js.map