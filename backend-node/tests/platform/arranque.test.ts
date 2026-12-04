import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { PoolPlataforma } from '../../src/platform/http/server.js';
import { buildServer } from '../../src/platform/http/server.js';
import { testConfig } from '../helpers/config.js';

/** Pool falso: ninguna ruta de plataforma debe tocar la base de datos al arrancar. */
const poolFalso: PoolPlataforma = {
  connect: async () => {
    throw new Error('pool falso: no hay conexion');
  },
  query: async () => ({ rows: [] }),
};

describe('arranque del servidor con modulos registrados', () => {
  let app: FastifyInstance | undefined;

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

  it('una ruta inexistente responde 404 con el formato de error de la API', async () => {
    app = buildServer({ config: testConfig(), logging: false, pool: poolFalso });
    const res = await app.inject({ method: 'GET', url: '/api/demo/v1/no-existe' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ codigo: 'NO_ENCONTRADO', mensaje: 'Ruta no encontrada' });
  });

  it('una mutacion de la API propia sin token CSRF responde 403', async () => {
    app = buildServer({ config: testConfig(), logging: false, pool: poolFalso });
    const res = await app.inject({ method: 'POST', url: '/api/demo/v1/catalogo/nada', payload: {} });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual(expect.objectContaining({ codigo: 'CSRF_INVALIDO' }));
  });
});
