/**
 * Autenticacion del namespace compat Guarani (ADR 0015) contra PostgreSQL real.
 * Equivalente a GuaraniSeguridadCompatIntegracionTest: escritura con credenciales incorrectas,
 * status publico sin credenciales y lectura con credenciales correctas.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const CREDENCIALES = { usuario: 'demo-usuario', clave: 'demo-clave-sintetica' } as const;
const basic = (usuario: string, clave: string): string =>
  `Basic ${Buffer.from(`${usuario}:${clave}`).toString('base64')}`;
const AUTORIZACION_CORRECTA = { authorization: basic(CREDENCIALES.usuario, CREDENCIALES.clave) };
const AUTORIZACION_INCORRECTA = { authorization: basic(CREDENCIALES.usuario, 'clave-equivocada') };
const LECTURA = '/guarani/rest/v2/alumnos-pasivos?fecha_desde=2027-01-01&fecha_hasta=2027-12-31';
const ESCRITURA = '/guarani/rest/v2/cursos';

describe('compat Guarani: seguridad Basic (PostgreSQL real)', () => {
  let base: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    base = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: base.url, max: 4 });
    app = Fastify();
    await app.register(compatPlugin, {
      pool,
      credenciales: CREDENCIALES,
      tenantId: 'tenant-sintetico',
    });
    await app.ready();
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
    if (base !== undefined) await base.cerrar();
  });

  it('escrituraConCredencialesIncorrectasResponde401', async () => {
    const r = await app.inject({
      method: 'POST',
      url: ESCRITURA,
      headers: { ...AUTORIZACION_INCORRECTA, 'content-type': 'application/json' },
      payload: {},
    });
    expect(r.statusCode).toBe(401);
  });

  it('lecturaSinCredencialesResponde401ConWwwAuthenticate', async () => {
    const r = await app.inject({ method: 'GET', url: LECTURA });
    expect(r.statusCode).toBe(401);
    expect(r.headers['www-authenticate']).toMatch(/^Basic/);
  });

  it('escrituraSinCredencialesResponde401AntesDeValidarCsrfNiSesion', async () => {
    const r = await app.inject({ method: 'POST', url: ESCRITURA, payload: {} });
    expect(r.statusCode).toBe(401);
    expect(r.headers['www-authenticate']).toMatch(/^Basic/);
  });

  it('lecturaConCredencialesIncorrectasResponde401', async () => {
    const r = await app.inject({ method: 'GET', url: LECTURA, headers: AUTORIZACION_INCORRECTA });
    expect(r.statusCode).toBe(401);
    expect(r.headers['www-authenticate']).toMatch(/^Basic/);
  });

  it('statusSinCredencialesSigueRespondiendo200', async () => {
    const r = await app.inject({ method: 'GET', url: '/guarani/rest/v1/status' });
    expect(r.statusCode).toBe(200);
  });

  it('lecturaConCredencialesCorrectasLlegaAlControlador', async () => {
    const r = await app.inject({ method: 'GET', url: LECTURA, headers: AUTORIZACION_CORRECTA });
    expect(r.statusCode).toBe(200);
  });
});
