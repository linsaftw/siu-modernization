/**
 * Equivalente Node de AccesoIntegracionTest#reseteoCierraSesionesPreviasDelUsuario (y logout invalida):
 * confirmar el reseteo de clave cierra las sesiones abiertas del usuario (401 despues). PostgreSQL real.
 */
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ClaveHasher } from '../../src/modules/acceso/clave-hasher.js';
import { sembrarAccesoDemo } from '../../src/modules/acceso/semilla.js';
import { createPool } from '../../src/platform/db/pool.js';
import { buildServer } from '../../src/platform/http/server.js';
import { testConfig } from '../helpers/config.js';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('Falta DATABASE_URL: se requiere PostgreSQL 17 con migraciones.');
const CLAVE = 'Clave-Sintetica-2027!';
const CLAVE_NUEVA = 'Clave-Nueva-Sintetica-2028!';
const BASE = '/api/demo/v1/acceso';
const claves = ['LOGIN_MAX_IP', 'LOGIN_MAX_USUARIO', 'RECUPERACION_MAX_IP', 'RECUPERACION_MAX_USUARIO'];

describe('acceso: el reseteo de clave cierra las sesiones previas (PostgreSQL real)', () => {
  let app: FastifyInstance;
  let pool: ReturnType<typeof createPool>;
  const previo = { ...process.env };

  beforeAll(async () => {
    for (const k of claves) process.env[k] = '100000';
    const config = testConfig({
      database: { url, poolMax: 5, idleTimeoutMs: 1_000, connectionTimeoutMs: 5_000, statementTimeoutMs: 20_000 },
    });
    pool = createPool(config.database);
    await sembrarAccesoDemo(pool, new ClaveHasher(), CLAVE);
    app = buildServer({ config, pool });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
    for (const k of claves) {
      if (previo[k] === undefined) delete process.env[k];
      else process.env[k] = previo[k];
    }
  });

  async function crearUsuario(): Promise<{ id: number; usuario: string }> {
    const usuario = `sesion.${randomUUID().slice(0, 8)}`;
    const hash = await new ClaveHasher().hashear(CLAVE);
    const r = await pool.query(
      `INSERT INTO acc_usuario (institucion_id, usuario, correo, nombre_visible, rol, clave_hash)
       VALUES ((SELECT id FROM acc_institucion WHERE codigo = 'INST-SINT-A'), $1, $2, 'Usuario sintetico', 'ALUMNO', $3)
       RETURNING id`,
      [usuario, `${usuario}@demo.example`, hash]);
    return { id: Number((r.rows[0] as { id: number | string }).id), usuario };
  }

  async function login(usuario: string): Promise<string> {
    const c = await app.inject({ method: 'GET', url: `${BASE}/csrf` });
    const t = c.json() as { nombreCabecera: string; token: string };
    const r = await app.inject({
      method: 'POST', url: `${BASE}/sesiones`,
      headers: { [t.nombreCabecera]: t.token, cookie: c.cookies.map((k) => `${k.name}=${k.value}`).join('; '), 'content-type': 'application/json' },
      payload: { usuario, clave: CLAVE },
    });
    expect(r.statusCode, r.body).toBe(200);
    const m = new Map(c.cookies.map((k) => [k.name, k.value]));
    for (const k of r.cookies) m.set(k.name, k.value);
    return [...m].map(([n, v]) => `${n}=${v}`).join('; ');
  }

  const sesion = (cookie: string) => app.inject({ method: 'GET', url: `${BASE}/sesion`, headers: { cookie } });

  async function anonimoPost(path: string, payload: object) {
    const c = await app.inject({ method: 'GET', url: `${BASE}/csrf` });
    const t = c.json() as { nombreCabecera: string; token: string };
    return app.inject({
      method: 'POST', url: `${BASE}${path}`,
      headers: { [t.nombreCabecera]: t.token, cookie: c.cookies.map((k) => `${k.name}=${k.value}`).join('; '), 'content-type': 'application/json' },
      payload,
    });
  }

  it('confirmar el reseteo deja en 401 la sesion abierta y la otra del mismo usuario; las de otros usuarios siguen', async () => {
    const { id, usuario } = await crearUsuario();
    const otro = await crearUsuario();
    const abierta1 = await login(usuario);
    const abierta2 = await login(usuario);
    const ajena = await login(otro.usuario);
    expect((await sesion(abierta1)).statusCode).toBe(200);

    const sol = await anonimoPost('/recuperaciones', { usuario });
    expect(sol.statusCode, sol.body).toBe(202);
    const buzon = await pool.query(
      'SELECT cuerpo FROM acc_buzon_simulado WHERE usuario_id = $1 ORDER BY id DESC LIMIT 1', [id]);
    const cuerpo = (buzon.rows[0] as { cuerpo: string }).cuerpo;
    const token = /token=([A-Za-z0-9_-]{43})/.exec(cuerpo)?.[1];
    expect(token, 'el correo simulado debe contener el token').toBeDefined();

    const conf = await anonimoPost('/recuperaciones/confirmaciones', { token, clave: CLAVE_NUEVA });
    expect(conf.statusCode, conf.body).toBe(204);

    expect((await sesion(abierta1)).statusCode, 'el reseteo debe cerrar sesiones abiertas').toBe(401);
    expect((await sesion(abierta2)).statusCode).toBe(401);
    expect((await sesion(ajena)).statusCode, 'otro usuario conserva su sesion').toBe(200);
  });

  it('logout invalida la sesion en el servidor', async () => {
    const { usuario } = await crearUsuario();
    const cookie = await login(usuario);
    const c = await app.inject({ method: 'GET', url: `${BASE}/csrf`, headers: { cookie } });
    const t = c.json() as { nombreCabecera: string; token: string };
    const out = await app.inject({ method: 'DELETE', url: `${BASE}/sesiones`, headers: { cookie, [t.nombreCabecera]: t.token } });
    expect(out.statusCode, out.body).toBe(204);
    expect((await sesion(cookie)).statusCode).toBe(401);
  });
});
