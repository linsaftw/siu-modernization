import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

describe('namespace compat stateless con PostgreSQL real', () => {
  let base: DbAislada | undefined;
  let pool: pg.Pool | undefined;
  let app: FastifyInstance | undefined;

  beforeAll(async () => {
    base = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: base.url, max: 4 });
    app = Fastify();
    await app.register(compatPlugin, {
      pool,
      credenciales: { usuario: 'demo-usuario', clave: 'demo-clave-sintetica' },
      tenantId: 'tenant-sintetico',
    });
    await app.ready();
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
    if (base !== undefined) await base.cerrar();
  });

  it('elNamespaceNoCreaSesionNiCookies', async () => {
    const r = await app!.inject({ method: 'GET', url: '/guarani/rest/v2/alumnos-pasivos' });
    expect(r.headers['set-cookie']).toBeUndefined();
  });
});
