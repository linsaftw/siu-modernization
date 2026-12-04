/**
 * Equivalente Node de InscripcionLoginRealIntegracionTest#rolNoAlumnoRecibe403AlLeerYAlInscribirse:
 * un docente con sesion real no puede leer la oferta ni inscribirse (403 rol_no_alumno); sin sesion, 401.
 */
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
const BASE = '/api/demo/v1/inscripcion';

describe('inscripcion: rol no alumno con login real (PostgreSQL real)', () => {
  let app: FastifyInstance;
  let pool: ReturnType<typeof createPool>;
  const previo = { ...process.env };

  beforeAll(async () => {
    process.env['LOGIN_MAX_IP'] = '100000';
    process.env['LOGIN_MAX_USUARIO'] = '100000';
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
    for (const k of ['LOGIN_MAX_IP', 'LOGIN_MAX_USUARIO']) {
      if (previo[k] === undefined) delete process.env[k];
      else process.env[k] = previo[k];
    }
  });

  async function login(usuario: string): Promise<{ cookie: string; csrf: string }> {
    const c = await app.inject({ method: 'GET', url: '/api/demo/v1/acceso/csrf' });
    const t = c.json() as { nombreCabecera: string; token: string };
    const previas = c.cookies.map((k) => `${k.name}=${k.value}`).join('; ');
    const r = await app.inject({
      method: 'POST', url: '/api/demo/v1/acceso/sesiones',
      headers: { [t.nombreCabecera]: t.token, cookie: previas, 'content-type': 'application/json' },
      payload: { usuario, clave: CLAVE },
    });
    expect(r.statusCode, `login ${usuario}: ${r.body}`).toBe(200);
    const m = new Map(c.cookies.map((k) => [k.name, k.value]));
    for (const k of r.cookies) m.set(k.name, k.value);
    return { cookie: [...m].map(([n, v]) => `${n}=${v}`).join('; '), csrf: t.token };
  }

  it('docente: leer la oferta e inscribirse responden 403 rol_no_alumno', async () => {
    const s = await login('docente.a');
    const oferta = await app.inject({ method: 'GET', url: `${BASE}/ofertas`, headers: { cookie: s.cookie } });
    expect(oferta.statusCode, oferta.body).toBe(403);
    expect((oferta.json() as { codigo: string }).codigo).toBe('rol_no_alumno');
    const insc = await app.inject({
      method: 'POST', url: `${BASE}/solicitudes`,
      headers: { cookie: s.cookie, 'x-csrf-token': s.csrf, 'idempotency-key': `idem-docente-${Date.now()}`, 'content-type': 'application/json' },
      payload: { ofertaId: 'inexistente' },
    });
    expect(insc.statusCode, insc.body).toBe(403);
    expect((insc.json() as { codigo: string }).codigo).toBe('rol_no_alumno');
  });

  it('sin sesion: 401 al leer y al inscribirse', async () => {
    expect((await app.inject({ method: 'GET', url: `${BASE}/ofertas` })).statusCode).toBe(401);
    const c = await app.inject({ method: 'GET', url: '/api/demo/v1/acceso/csrf' });
    const t = c.json() as { nombreCabecera: string; token: string };
    const r = await app.inject({
      method: 'POST', url: `${BASE}/solicitudes`,
      headers: { [t.nombreCabecera]: t.token, cookie: c.cookies.map((k) => `${k.name}=${k.value}`).join('; '), 'content-type': 'application/json' },
      payload: { ofertaId: 'x' },
    });
    expect(r.statusCode, r.body).toBe(401);
  });
});
