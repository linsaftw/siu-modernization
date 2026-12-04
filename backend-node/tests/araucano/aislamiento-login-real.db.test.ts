/**
 * Equivalente Node de AraucanoAislamientoLoginRealIntegracionTest.java: A01 con LOGIN REAL
 * (POST /acceso/sesiones) sobre el servidor completo y PostgreSQL real. La institucion sale de la sesion.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/platform/db/pool.js';
import { buildServer } from '../../src/platform/http/server.js';
import { ClaveHasher } from '../../src/modules/acceso/clave-hasher.js';
import { sembrarAccesoDemo } from '../../src/modules/acceso/semilla.js';
import { testConfig } from '../helpers/config.js';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('Falta DATABASE_URL: se requiere PostgreSQL 17 con las migraciones y la semilla de acceso.');

const CLAVE = 'Clave-Sintetica-2027!';
const BASE = '/api/demo/v1/araucano';
const SOLICITUD = { archivos: [1], codificacion: 'UTF-8' };

describe('araucano aislamiento con login real (PostgreSQL real)', () => {
  let app: FastifyInstance;
  let pool: ReturnType<typeof createPool>;
  const previo = { ...process.env };

  beforeAll(async () => {
    process.env['ARAUCANO_SINTETICO_HABILITADO'] = 'true';
    process.env['ARAUCANO_EXPORT_PERMITIR_LAYOUT_PROVISIONAL'] = 'true';
    process.env['LOGIN_MAX_IP'] = '100000';
    process.env['LOGIN_MAX_USUARIO'] = '100000';
    const config = testConfig({
      database: { url: url, poolMax: 5, idleTimeoutMs: 1_000, connectionTimeoutMs: 5_000, statementTimeoutMs: 20_000 },
    });
    pool = createPool(config.database);
    // Cuentas demo con hash bcrypt real: este test hace login de verdad.
    await sembrarAccesoDemo(pool, new ClaveHasher(), CLAVE);
    app = buildServer({ config, pool });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
    for (const k of ['ARAUCANO_SINTETICO_HABILITADO', 'ARAUCANO_EXPORT_PERMITIR_LAYOUT_PROVISIONAL', 'LOGIN_MAX_IP', 'LOGIN_MAX_USUARIO']) {
      if (previo[k] === undefined) delete process.env[k];
      else process.env[k] = previo[k];
    }
  });

  interface Sesion { cookie: string; csrf: string }

  async function login(usuario: string): Promise<Sesion> {
    const c = await app.inject({ method: 'GET', url: '/api/demo/v1/acceso/csrf' });
    const t = c.json() as { nombreCabecera: string; token: string };
    const cookies = c.cookies.map((k) => `${k.name}=${k.value}`).join('; ');
    const r = await app.inject({
      method: 'POST', url: '/api/demo/v1/acceso/sesiones',
      headers: { [t.nombreCabecera]: t.token, cookie: cookies, 'content-type': 'application/json' },
      payload: { usuario, clave: CLAVE },
    });
    expect(r.statusCode, `login ${usuario}: ${r.body}`).toBe(200);
    const nuevas = new Map(c.cookies.map((k) => [k.name, k.value]));
    for (const k of r.cookies) nuevas.set(k.name, k.value);
    return { cookie: [...nuevas].map(([n, v]) => `${n}=${v}`).join('; '), csrf: t.token };
  }

  const leer = (s: Sesion, path: string) => app.inject({ method: 'GET', url: `${BASE}${path}`, headers: { cookie: s.cookie } });
  const mutar = (s: Sesion, metodo: 'POST' | 'PUT', path: string, cuerpo?: unknown) =>
    app.inject({
      method: metodo, url: `${BASE}${path}`,
      headers: { cookie: s.cookie, 'x-csrf-token': s.csrf, ...(cuerpo === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(cuerpo === undefined ? {} : { payload: cuerpo as object }),
    });

  it('cada institucion solo exporta sus propios registros', async () => {
    const a = await login('admin.a');
    const b = await login('admin.b');
    const anio = 2041;
    expect((await mutar(a, 'POST', `/fuente-sintetica/${anio}`)).statusCode).toBe(200);
    const exB = await mutar(b, 'POST', `/periodos/${anio}/exportaciones`, SOLICITUD);
    expect(exB.statusCode, exB.body).toBe(200);
    expect((exB.json() as Array<{ registros: number }>)[0]?.registros).toBe(0);
    const exA = await mutar(a, 'POST', `/periodos/${anio}/exportaciones`, SOLICITUD);
    expect(exA.statusCode, exA.body).toBe(200);
    expect((exA.json() as Array<{ registros: number }>)[0]?.registros).toBeGreaterThan(0);
    const filasB = await pool.query(
      `SELECT count(*)::int AS n FROM araucano_fuente_registro WHERE institucion = 'INST-SINT-B' AND periodo_anio = $1`, [anio]);
    expect((filasB.rows[0] as { n: number }).n).toBe(0);
  });

  it('una exportacion ajena no se consulta ni se descarga', async () => {
    const a = await login('admin.a');
    const b = await login('admin.b');
    const anio = 2042;
    await mutar(a, 'POST', `/fuente-sintetica/${anio}`);
    const ex = await mutar(a, 'POST', `/periodos/${anio}/exportaciones`, SOLICITUD);
    const id = (ex.json() as Array<{ id: number }>)[0]?.id;
    expect((await leer(a, `/exportaciones/${id}`)).statusCode).toBe(200);
    expect((await leer(b, `/exportaciones/${id}`)).statusCode).toBe(404);
    expect((await leer(b, `/exportaciones/${id}/contenido`)).statusCode).toBe(404);
    expect((await leer(a, `/exportaciones/${id}/contenido`)).statusCode).toBe(200);
  });

  it('el catalogo de titulos es del tenant de la sesion', async () => {
    const a = await login('admin.a');
    const b = await login('admin.b');
    expect((await mutar(a, 'PUT', '/titulos/TITX1', { nombre: 'Titulo exclusivo de A' })).statusCode).toBe(200);
    expect((await leer(b, '/titulos?limit=200')).body).not.toContain('Titulo exclusivo de A');
    expect((await mutar(b, 'PUT', '/titulos/TITX1', { nombre: 'Titulo exclusivo de B' })).statusCode).toBe(200);
    const listaA = (await leer(a, '/titulos?limit=200')).body;
    expect(listaA).toContain('Titulo exclusivo de A');
    expect(listaA).not.toContain('Titulo exclusivo de B');
    const n = await pool.query(`SELECT count(*)::int AS n FROM araucano_titulo WHERE codigo = 'TITX1'`);
    expect((n.rows[0] as { n: number }).n).toBe(2);
  });

  it('institucion ajena en el parametro responde 403 ARAU-403-INSTITUCION', async () => {
    const a = await login('admin.a');
    const ex = await mutar(a, 'POST', '/periodos/2043/exportaciones', { ...SOLICITUD, institucion: 'INST-SINT-B' });
    expect(ex.statusCode, ex.body).toBe(403);
    expect((ex.json() as { codigo: string }).codigo).toBe('ARAU-403-INSTITUCION');
    const si = await mutar(a, 'POST', '/fuente-sintetica/2043?institucion=INST-SINT-B');
    expect(si.statusCode, si.body).toBe(403);
    expect((si.json() as { codigo: string }).codigo).toBe('ARAU-403-INSTITUCION');
  });

  it('institucion propia en el parametro es aceptada', async () => {
    const a = await login('admin.a');
    const si = await mutar(a, 'POST', '/fuente-sintetica/2044?institucion=INST-SINT-A');
    expect(si.statusCode, si.body).toBe(200);
  });

  it('rol cruzado recibe 403 con ARAU-403-ROL', async () => {
    const an = await login('analista.a');
    const ex = await mutar(an, 'POST', '/periodos/2045/exportaciones', SOLICITUD);
    expect(ex.statusCode, ex.body).toBe(403);
    expect((ex.json() as { codigo: string }).codigo).toBe('ARAU-403-ROL');
    expect((await leer(an, '/titulos')).statusCode).toBe(200);
    const al = await leer(await login('alumno.a'), '/titulos');
    expect(al.statusCode, al.body).toBe(403);
    expect((al.json() as { codigo: string }).codigo).toBe('ARAU-403-ROL');
  });
});
