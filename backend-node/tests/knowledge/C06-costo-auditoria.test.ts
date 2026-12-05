/**
 * C06 costo, auditoria completa y decision de borrado (PURGE), por HTTP real y PostgreSQL real (base aislada).
 * (1) costo registrado = tokens * tarifa documentada (nunca 0 fijo para una consulta con tokens > 0).
 * (2) fuentes, ediciones y revocacion de membresias quedan auditadas OK y DENEGADA, con actor hasheado y sin PII.
 * (3) decision PURGE: el borrado es sincrono y transaccional; no encola jobs PURGE y deja solo ANON en la auditoria.
 * Datos sinteticos unicamente.
 */
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/platform/db/pool.js';
import { buildServer } from '../../src/platform/http/server.js';
import { ClaveHasher } from '../../src/modules/acceso/clave-hasher.js';
import { sembrarAccesoDemo } from '../../src/modules/acceso/semilla.js';
import { hashSujeto, VALOR_ANONIMO } from '../../src/modules/knowledge/auditoria/registro.js';
import { estimarCostoMicros, estimarTokens, TARIFA_MICROS_POR_TOKEN } from '../../src/modules/knowledge/auditoria/costo.js';
import { suprimirSujeto } from '../../src/modules/knowledge/borrado/supresion.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';
import { testConfig } from '../helpers/config.js';

const CLAVE = 'Clave-Sintetica-2027!';
const TENANT = 'INST-SINT-A';
const BASE_ACCESO = '/api/demo/v1/acceso';
const BASE_KN = '/api/demo/v1/knowledge';

interface Sesion {
  cookie: string;
  csrf: string;
}

describe('costo puro de auditoria', () => {
  it('estima costo en micro-unidades con la tarifa documentada y rechaza valores invalidos', () => {
    expect(estimarCostoMicros(0)).toBe(0);
    expect(estimarCostoMicros(5)).toBe(5 * TARIFA_MICROS_POR_TOKEN);
    expect(estimarTokens('abcdefgh')).toBe(2);
    expect(estimarTokens('abcde')).toBe(2);
    expect(() => estimarCostoMicros(-1)).toThrow(RangeError);
    expect(() => estimarCostoMicros(1.5)).toThrow(RangeError);
  });
});

describe('C06 costo y auditoria por HTTP (PostgreSQL real)', () => {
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

  type FilaAuditoria = { actor_hash: string; operation: string; outcome: string; tokens: string; cost_micros: string; subject_hash: string | null };
  const auditoriaDe = async (operacion: string, actor: string) =>
    (
      await pool.query<FilaAuditoria>(
        'SELECT actor_hash, operation, outcome, tokens, cost_micros, subject_hash FROM kn_audit WHERE tenant_id = $1 AND operation = $2 AND actor_hash = $3',
        [TENANT, operacion, hashSujeto(TENANT, actor)],
      )
    ).rows;

  it('(1) una consulta registra costo = tokens * tarifa, no 0', async () => {
    const alumno = await login('alumno.a');
    const consulta = 'pregunta sintetica de costo 4412';
    const r = await post(alumno, `${BASE_KN}/search`, { scope: 'COURSE', scopeId: 'c1', consulta });
    expect(r.statusCode, r.body).toBe(200);
    const filas = await auditoriaDe('CONSULTA', 'alumno.a');
    expect(filas.length).toBeGreaterThanOrEqual(1);
    const fila = filas.at(-1)!;
    const tokens = Number(fila.tokens);
    expect(tokens).toBe(estimarTokens(consulta));
    expect(Number(fila.cost_micros)).toBe(estimarCostoMicros(tokens));
    expect(Number(fila.cost_micros)).toBeGreaterThan(0);
    expect(JSON.stringify(filas)).not.toContain(consulta);
  }, 30_000);

  it('(2) alta de edicion auditada OK; sin membresia, DENEGADA; sin texto ni member_id en claro', async () => {
    const alumno = await login('alumno.a');
    const ok = await post(alumno, `${BASE_KN}/editions`, { scope: 'COURSE', scopeId: 'c1', disciplina: 'sint-aud', versiones: ['v-aud-1'] });
    expect([200, 201]).toContain(ok.statusCode);
    const aOk = await auditoriaDe('EDICION_REGISTRAR', 'alumno.a');
    expect(aOk.some((f) => f.outcome === 'OK')).toBe(true);

    const ajeno = await login('alumno.b');
    const no = await post(ajeno, `${BASE_KN}/editions`, { scope: 'COURSE', scopeId: 'c1', disciplina: 'sint-aud', versiones: ['v-aud-2'] });
    expect(no.statusCode).toBe(403);
    const bDen = await pool.query<{ outcome: string }>(
      "SELECT outcome FROM kn_audit WHERE tenant_id = $1 AND operation = 'EDICION_REGISTRAR' AND actor_hash = $2",
      ['INST-SINT-B', hashSujeto('INST-SINT-B', 'alumno.b')],
    );
    expect(bDen.rows.map((f) => f.outcome)).toContain('DENEGADA');

    const todas = await pool.query<FilaAuditoria>("SELECT * FROM kn_audit WHERE operation = 'EDICION_REGISTRAR'");
    expect(JSON.stringify(todas.rows)).not.toContain('alumno.a');
    expect(JSON.stringify(todas.rows)).not.toContain('v-aud-1');
  }, 30_000);

  it('(2) alta de fuente: OWNER OK (201), CONTRIBUTOR DENEGADA (403)', async () => {
    const registro = { doiCrudo: 'https://doi.org/10.1234/AUD.2027', version: 'PUBLISHED', titulo: 'Sintetico auditoria', origen: 'FIXTURE', licencia: 'CC-BY-4.0', retractacion: 'NONE' };
    const admin = await login('admin.a');
    const ok = await post(admin, `${BASE_KN}/sources`, { scope: 'COURSE', scopeId: 'c1', disciplina: 'sint-aud', registros: [registro] });
    expect(ok.statusCode, ok.body).toBe(201);
    expect((await auditoriaDe('FUENTE_REGISTRAR', 'admin.a')).some((f) => f.outcome === 'OK')).toBe(true);

    const alumno = await login('alumno.a');
    const no = await post(alumno, `${BASE_KN}/sources`, { scope: 'COURSE', scopeId: 'c1', disciplina: 'sint-aud', registros: [registro] });
    expect(no.statusCode).toBe(403);
    expect((await auditoriaDe('FUENTE_REGISTRAR', 'alumno.a')).some((f) => f.outcome === 'DENEGADA')).toBe(true);
  }, 30_000);

  it('(2) revocacion de membresia: OWNER OK con sujeto hasheado; CONTRIBUTOR DENEGADA', async () => {
    const alumno = await login('alumno.a');
    const no = await post(alumno, `${BASE_KN}/memberships/revoke`, { scope: 'COURSE', scopeId: 'c1', memberId: 'docente.a' });
    expect(no.statusCode).toBe(403);
    expect((await auditoriaDe('MEMBRESIA_REVOCAR', 'alumno.a')).some((f) => f.outcome === 'DENEGADA')).toBe(true);

    const admin = await login('admin.a');
    const ok = await post(admin, `${BASE_KN}/memberships/revoke`, { scope: 'COURSE', scopeId: 'c1', memberId: 'docente.a' });
    expect(ok.statusCode, ok.body).toBe(200);
    const filas = await auditoriaDe('MEMBRESIA_REVOCAR', 'admin.a');
    const fila = filas.find((f) => f.outcome === 'OK');
    expect(fila?.subject_hash).toBe(hashSujeto(TENANT, 'docente.a'));
    expect(JSON.stringify(filas)).not.toContain('docente.a');
  }, 30_000);

  it('(3) decision PURGE: el borrado es sincrono, no encola jobs PURGE y anonimiza la auditoria a ANON', async () => {
    const antes = await pool.query<{ n: string }>("SELECT count(*)::text AS n FROM kn_job WHERE kind = 'PURGE'");
    const res = await suprimirSujeto(pool, TENANT, 'alumno.a');
    expect(res.auditoriasAnonimizadas).toBeGreaterThanOrEqual(1);
    const despues = await pool.query<{ n: string }>("SELECT count(*)::text AS n FROM kn_job WHERE kind = 'PURGE'");
    expect(despues.rows[0]?.n).toBe(antes.rows[0]?.n);

    const restos = await pool.query<{ n: string }>(
      'SELECT count(*)::text AS n FROM kn_audit WHERE tenant_id = $1 AND (actor_hash = $2 OR subject_hash = $2)',
      [TENANT, hashSujeto(TENANT, 'alumno.a')],
    );
    expect(restos.rows[0]?.n).toBe('0');
    const borrado = await pool.query<{ actor_hash: string; subject_hash: string }>(
      "SELECT actor_hash, subject_hash FROM kn_audit WHERE tenant_id = $1 AND operation = 'BORRADO_SUJETO' ORDER BY id DESC LIMIT 1",
      [TENANT],
    );
    expect(borrado.rows[0]).toEqual({ actor_hash: VALOR_ANONIMO, subject_hash: VALOR_ANONIMO });
  }, 30_000);
});
