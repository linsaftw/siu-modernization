/**
 * C06 extremo a extremo por HTTP: servidor real (buildServer), login real, CSRF real y PostgreSQL real
 * (base aislada por run). Datos sinteticos (INST-SINT-A, usuarios de la semilla demo).
 * Cubre: consulta auditada, aporte auditado, borrado por HTTP (aportes eliminados, auditoria anonimizada),
 * 401 sin sesion, 403 por CSRF ausente y 403 por borrar a otro miembro sin rol ADMIN.
 */
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/platform/db/pool.js';
import { buildServer } from '../../src/platform/http/server.js';
import { ClaveHasher } from '../../src/modules/acceso/clave-hasher.js';
import { sembrarAccesoDemo } from '../../src/modules/acceso/semilla.js';
import { hashSujeto, VALOR_ANONIMO } from '../../src/modules/knowledge/auditoria/registro.js';
import { TARIFA_MICROS_POR_TOKEN } from '../../src/modules/knowledge/auditoria/costo.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';
import { testConfig } from '../helpers/config.js';

const CLAVE = 'Clave-Sintetica-2027!';
const TENANT = 'INST-SINT-A';
const BASE_ACCESO = '/api/demo/v1/acceso';
const BASE_KN = '/api/demo/v1/knowledge';
const BORRADO = `${BASE_KN}/borrado-sujeto`;

interface Sesion {
  cookie: string;
  csrf: string;
}

describe('C06 HTTP: auditoria y borrado extremo a extremo (PostgreSQL real)', () => {
  let db: DbAislada | undefined;
  let pool: ReturnType<typeof createPool>;
  let app: FastifyInstance;
  const previo = { ...process.env };

  beforeAll(async () => {
    process.env['LOGIN_MAX_IP'] = '100000';
    process.env['LOGIN_MAX_USUARIO'] = '100000';
    db = await prepararDbAislada();
    const config = testConfig({
      database: { url: db.url, poolMax: 5, idleTimeoutMs: 1_000, connectionTimeoutMs: 5_000, statementTimeoutMs: 20_000 },
    });
    pool = createPool(config.database);
    await sembrarAccesoDemo(pool, new ClaveHasher(), CLAVE);
    // Membresias sinteticas en el scope COURSE/c1 del tenant de la institucion A.
    const membresia = (miembro: string, rol: string) =>
      pool.query(
        'INSERT INTO kn_membership (id, tenant_id, scope, scope_id, member_id, role) VALUES ($1, $2, $3, $4, $5, $6)',
        [randomUUID(), TENANT, 'COURSE', 'c1', miembro, rol],
      );
    await membresia('alumno.a', 'CONTRIBUTOR');
    await membresia('docente.a', 'CONTRIBUTOR');
    await membresia('admin.a', 'OWNER');
    app = buildServer({ config, pool });
    await app.ready();
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
    for (const k of ['LOGIN_MAX_IP', 'LOGIN_MAX_USUARIO']) {
      if (previo[k] === undefined) delete process.env[k];
      else process.env[k] = previo[k];
    }
  });

  async function login(usuario: string): Promise<Sesion> {
    const c = await app.inject({ method: 'GET', url: `${BASE_ACCESO}/csrf` });
    const t = c.json() as { nombreCabecera: string; token: string };
    const cookies = c.cookies.map((k) => `${k.name}=${k.value}`).join('; ');
    const r = await app.inject({
      method: 'POST',
      url: `${BASE_ACCESO}/sesiones`,
      headers: { [t.nombreCabecera]: t.token, cookie: cookies, 'content-type': 'application/json' },
      payload: { usuario, clave: CLAVE },
    });
    expect(r.statusCode, `login ${usuario}: ${r.body}`).toBe(200);
    const nuevas = new Map(c.cookies.map((k) => [k.name, k.value]));
    for (const k of r.cookies) nuevas.set(k.name, k.value);
    return { cookie: [...nuevas].map(([n, v]) => `${n}=${v}`).join('; '), csrf: t.token };
  }

  const post = (s: Sesion, url: string, cuerpo: unknown) =>
    app.inject({
      method: 'POST',
      url,
      headers: { cookie: s.cookie, 'x-csrf-token': s.csrf, 'content-type': 'application/json' },
      payload: cuerpo as object,
    });

  it('una consulta por HTTP queda auditada con actor hasheado y sin texto de la consulta', async () => {
    const alumno = await login('alumno.a');
    const consulta = 'pregunta sintetica unica 7731';
    const r = await post(alumno, `${BASE_KN}/search`, { scope: 'COURSE', scopeId: 'c1', consulta });
    expect(r.statusCode, r.body).toBe(200);
    const { rows } = await pool.query<{ actor_hash: string; operation: string; outcome: string; tokens: string; cost_micros: string; subject_hash: string | null }>(
      "SELECT actor_hash, operation, outcome, tokens, cost_micros, subject_hash FROM kn_audit WHERE tenant_id = $1 AND operation = 'CONSULTA' AND actor_hash = $2",
      [TENANT, hashSujeto(TENANT, 'alumno.a')],
    );
    expect(rows.length).toBeGreaterThanOrEqual(1);
    const fila = rows[0]!;
    expect(fila.outcome).toBe('OK');
    expect(Number(fila.tokens)).toBeGreaterThan(0);
    expect(Number(fila.cost_micros)).toBe(Number(fila.tokens) * TARIFA_MICROS_POR_TOKEN);
    expect(JSON.stringify(rows)).not.toContain('alumno.a');
    expect(JSON.stringify(rows)).not.toContain(consulta);
  }, 30_000);

  it('una consulta denegada (sin membresia) queda auditada como DENEGADA', async () => {
    const alumnoB = await login('alumno.b');
    const r = await post(alumnoB, `${BASE_KN}/search`, { scope: 'COURSE', scopeId: 'c1', consulta: 'x' });
    expect(r.statusCode).toBe(403);
    const { rows } = await pool.query(
      "SELECT outcome FROM kn_audit WHERE tenant_id = $1 AND actor_hash = $2 AND operation = 'CONSULTA'",
      ['INST-SINT-B', hashSujeto('INST-SINT-B', 'alumno.b')],
    );
    expect(rows.map((f) => (f as { outcome: string }).outcome)).toContain('DENEGADA');
  }, 30_000);

  it('un aporte por HTTP queda auditado y el borrado del sujeto elimina sus aportes y anonimiza su auditoria', async () => {
    const alumno = await login('alumno.a');
    const aporte = await post(alumno, `${BASE_KN}/contributions`, {
      scope: 'COURSE', scopeId: 'c1', body: 'Resumen sintetico para borrado', license: 'CC-BY-4.0',
    });
    expect(aporte.statusCode, aporte.body).toBe(201);
    const hashAlumno = hashSujeto(TENANT, 'alumno.a');
    const antes = await pool.query(
      "SELECT count(*)::int AS n FROM kn_audit WHERE tenant_id = $1 AND actor_hash = $2 AND operation = 'APORTE_CREAR'",
      [TENANT, hashAlumno],
    );
    expect((antes.rows[0] as { n: number }).n).toBeGreaterThanOrEqual(1);
    const aportesAntes = await pool.query(
      "SELECT count(*)::int AS n FROM kn_contribution WHERE tenant_id = $1 AND author_id = 'alumno.a'",
      [TENANT],
    );
    expect((aportesAntes.rows[0] as { n: number }).n).toBeGreaterThanOrEqual(1);

    const r = await post(alumno, BORRADO, {});
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ estado: 'SUPRIMIDO', aportesBorrados: expect.any(Number) });

    const aportesDespues = await pool.query(
      "SELECT count(*)::int AS n FROM kn_contribution WHERE tenant_id = $1 AND author_id = 'alumno.a'",
      [TENANT],
    );
    expect((aportesDespues.rows[0] as { n: number }).n).toBe(0);
    const sinHash = await pool.query('SELECT count(*)::int AS n FROM kn_audit WHERE tenant_id = $1 AND (actor_hash = $2 OR subject_hash = $2)', [TENANT, hashAlumno]);
    expect((sinHash.rows[0] as { n: number }).n).toBe(0);
    const anonimas = await pool.query(
      'SELECT count(*)::int AS n FROM kn_audit WHERE tenant_id = $1 AND actor_hash = $2',
      [TENANT, VALOR_ANONIMO],
    );
    expect((anonimas.rows[0] as { n: number }).n).toBeGreaterThanOrEqual(1);
  }, 30_000);

  it('sin sesion responde 401 y sin token CSRF responde 403', async () => {
    const sin = await app.inject({
      method: 'POST', url: BORRADO, headers: { 'content-type': 'application/json' }, payload: {},
    });
    expect(sin.statusCode).toBe(401);

    const docente = await login('docente.a');
    const sinCsrf = await app.inject({
      method: 'POST', url: BORRADO,
      headers: { cookie: docente.cookie, 'content-type': 'application/json' }, payload: {},
    });
    expect(sinCsrf.statusCode).toBe(403);
  }, 30_000);

  it('borrar a otro miembro sin rol ADMIN responde 403 y no borra nada', async () => {
    const docente = await login('docente.a');
    const r = await post(docente, BORRADO, { memberId: 'admin.a' });
    expect(r.statusCode, r.body).toBe(403);
    const { rows } = await pool.query(
      'SELECT count(*)::int AS n FROM kn_membership WHERE tenant_id = $1 AND member_id = $2',
      [TENANT, 'admin.a'],
    );
    expect((rows[0] as { n: number }).n).toBe(1);
  }, 30_000);

  it('un ADMIN puede suprimir a otro miembro del tenant', async () => {
    const admin = await login('admin.a');
    const docente = await login('docente.a');
    const aporte = await post(docente, `${BASE_KN}/contributions`, {
      scope: 'COURSE', scopeId: 'c1', body: 'Aporte sintetico de docente', license: 'CC0-1.0',
    });
    expect(aporte.statusCode, aporte.body).toBe(201);
    const r = await post(admin, BORRADO, { memberId: 'docente.a' });
    expect(r.statusCode, r.body).toBe(200);
    const restantes = await pool.query(
      "SELECT count(*)::int AS n FROM kn_contribution WHERE tenant_id = $1 AND author_id = 'docente.a'",
      [TENANT],
    );
    expect((restantes.rows[0] as { n: number }).n).toBe(0);
  }, 30_000);
});
