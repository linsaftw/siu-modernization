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

  it('laApiPropiaSigueSiendoLaMismaYNoRespondeComoCompat', async () => {
    const r = await app!.inject({ method: 'GET', url: '/api/demo/v1/acceso/csrf' });
    expect(r.statusCode).toBe(404);
    expect(r.json<{ codigo?: string }>().codigo).not.toBe('COMPAT_RUTA_NO_EXISTE'); // el plugin compat no intercepta la API propia
  });

  it('rutaCercanaAlSpecQueNoExisteResponde404ConCodigoExplicito', async () => {
    const r = await app!.inject({ method: 'GET', url: '/guarani/rest/v2/alumnos-pasivos-no-existe' });
    expect(r.statusCode).toBe(404);
    expect(r.json<{ codigo: string }>().codigo).toBe('COMPAT_RUTA_NO_EXISTE');
  });

  it('escrituraSobreRutaInexistenteNoExigeCsrfNiSesionResponde404', async () => {
    const r = await app!.inject({ method: 'POST', url: '/guarani/rest/v2/alumnos-pasivos-no-existe', payload: {} });
    expect(r.statusCode).toBe(404);
    expect(r.json<{ codigo: string }>().codigo).toBe('COMPAT_RUTA_NO_EXISTE');
  });

  it('operacionSoloDeV2Responde404EnV1', async () => {
    const r = await app!.inject({ method: 'GET', url: '/guarani/rest/v1/alumnos-pasivos' });
    expect(r.statusCode).toBe(404);
  });

  it('rutaInexistenteResponde404ConCodigoPropio', async () => {
    const r = await app!.inject({ method: 'GET', url: '/guarani/rest/v2/no-existe' });
    expect(r.statusCode).toBe(404);
    expect(r.json<{ codigo: string }>().codigo).toBe('COMPAT_RUTA_NO_EXISTE');
  });

  it('metodoNoDeclaradoResponde405ConAllow', async () => {
    const r = await app!.inject({ method: 'DELETE', url: '/guarani/rest/v1/status' });
    expect(r.statusCode).toBe(405);
    expect(r.headers['allow']).toBe('GET');
  });
});
