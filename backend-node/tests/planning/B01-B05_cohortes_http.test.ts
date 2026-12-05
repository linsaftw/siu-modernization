/**
 * B01 (preview y rechazo de CSV), B03 (as-of, stale, historia, filtros, export), B04 (RBAC por rol y ambito
 * de tenant en rutas HTTP) y B05 (reinicio con hash reproducible). Datos sinteticos, PostgreSQL real
 * de la base aislada del run (DATABASE_URL). Sin mocks de la base.
 */
import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrincipalAcceso, Rol } from '../../src/platform/auth/principal.js';
import { createPool } from '../../src/platform/db/pool.js';
import planningPlugin, { BASE_PLANNING } from '../../src/modules/planning/index.js';
import { crearFuente } from '../../src/modules/planning/repositorio.js';
import { testConfig } from '../helpers/config.js';

const url = process.env['DATABASE_URL'];
if (url === undefined || url === '') {
  throw new Error('Falta DATABASE_URL: planning HTTP con DB real requiere la base aislada del run.');
}
const cfg = testConfig();
const pool = createPool({ ...cfg.database, url, poolMax: 4 });

const CSV_VALIDO = 'student_id,eligible,continues\nAL-001,1,1\nAL-002,1,0\nAL-003,1,1\nAL-004,0,\nAL-005,1,1\n';

function sesion(rol: Rol, institucionId = 1): PrincipalAcceso {
  return { id: 100 + institucionId, institucionId, usuario: `${rol.toLowerCase()}-sint-${institucionId}`, rol, institucionCodigo: `INST-SINT-${institucionId}` };
}

const SESIONES: Record<string, PrincipalAcceso> = {
  admin: sesion('ADMIN'),
  analista: sesion('ANALISTA'),
  docente: sesion('DOCENTE'),
  alumno: sesion('ALUMNO'),
  adminOtro: sesion('ADMIN', 2),
};

let app: FastifyInstance;

async function llamar(
  metodo: 'GET' | 'POST',
  ruta: string,
  rol: keyof typeof SESIONES | 'anonimo',
  cuerpo?: unknown,
) {
  const headers: Record<string, string> = {};
  if (rol !== 'anonimo') headers['x-sesion-sintetica'] = rol;
  const opciones = { method: metodo, url: `${BASE_PLANNING}${ruta}`, headers };
  const res = await app.inject(cuerpo === undefined ? opciones : { ...opciones, payload: cuerpo as Record<string, unknown> });
  return res as unknown as { statusCode: number; headers: Record<string, unknown>; body: string; json: () => any };
}

async function nuevaFuente(code: string, staleAfterDays = 30): Promise<string> {
  const id = randomUUID();
  await crearFuente(pool, id, { tenantId: '1', code, kind: 'CSV', description: 'cohorte sintetica', staleAfterDays });
  return id;
}

describe('planning HTTP B01/B03/B04/B05', () => {
  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(planningPlugin, {
      pool,
      resolvePrincipal: (request: FastifyRequest) => {
        const clave = request.headers['x-sesion-sintetica'];
        return typeof clave === 'string' ? SESIONES[clave] : undefined;
      },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  describe('B01 preview y rechazo de CSV', () => {
    it('preview de CSV valido devuelve filas, hash y retencion sin persistir', async () => {
      const res = await llamar('POST', '/cohortes/preview', 'admin', { csv: CSV_VALIDO });
      expect(res.statusCode).toBe(200);
      const b = res.json();
      expect(b.ok).toBe(true);
      expect(b.filasValidas).toBe(5);
      expect(b.hash).toMatch(/^[0-9a-f]{64}$/);
      expect(b.resultado.elegibles).toBe(4);
      expect(b.resultado.desconocidos).toBe(0);
    });

    it('preview rechaza datos invalidos con errores por linea y sin resultado', async () => {
      const csv = 'student_id,eligible,continues\n=HYPERLINK,1,1\nAL-010,2,1\nAL-011,1,"x"\nAL-012,1,1\n';
      const b = (await llamar('POST', '/cohortes/preview', 'admin', { csv })).json();
      expect(b.ok).toBe(false);
      expect(b.resultado).toBeNull();
      expect(b.hash).toBeNull();
      const codigos = b.errores.map((e: { codigo: string }) => e.codigo);
      expect(codigos).toEqual(['FILA_INVALIDA', 'FILA_INVALIDA', 'FILA_INVALIDA']);
      expect(JSON.stringify(b.errores)).not.toContain('HYPERLINK');
    });

    it('importar un CSV con errores responde 422 y no crea snapshot', async () => {
      const fuente = await nuevaFuente(`FTE-B01-${randomUUID().slice(0, 6)}`);
      const res = await llamar('POST', '/cohortes/importar', 'admin', {
        sourceId: fuente,
        asOf: '2027-03-01',
        csv: 'student_id,eligible,continues\nAL-001,9,1\n',
      });
      expect(res.statusCode).toBe(422);
      expect(res.json().title).toBe('IMPORT_RECHAZADO');
      const hist = await llamar('GET', `/cohortes/${fuente}/historia`, 'admin');
      expect(hist.json()).toEqual([]);
    });
  });

  describe('B03 as-of, stale, historia, filtros y export', () => {
    it('corte as-of devuelve el snapshot vigente y no uno posterior', async () => {
      const fuente = await nuevaFuente(`FTE-B03A-${randomUUID().slice(0, 6)}`, 30);
      await llamar('POST', '/cohortes/importar', 'admin', { sourceId: fuente, asOf: '2027-03-01', csv: CSV_VALIDO });
      await llamar('POST', '/cohortes/importar', 'admin', {
        sourceId: fuente,
        asOf: '2027-06-01',
        csv: 'student_id,eligible,continues\nAL-001,1,0\n',
      });
      const abril = (await llamar('GET', `/cohortes/${fuente}/corte?asOf=2027-04-15`, 'admin')).json();
      expect(abril.snapshot.asOf).toBe('2027-03-01');
      expect(abril.resultado.elegibles).toBe(4);
      const antes = await llamar('GET', `/cohortes/${fuente}/corte?asOf=2027-02-01`, 'admin');
      expect(antes.statusCode).toBe(404);
      expect(antes.json().title).toBe('SIN_CORTE');
    });

    it('marca obsoleto cuando el corte supera stale_after_days', async () => {
      const fuente = await nuevaFuente(`FTE-B03S-${randomUUID().slice(0, 6)}`, 30);
      await llamar('POST', '/cohortes/importar', 'admin', { sourceId: fuente, asOf: '2027-03-01', csv: CSV_VALIDO });
      const fresco = (await llamar('GET', `/cohortes/${fuente}/corte?asOf=2027-03-20`, 'admin')).json();
      const viejo = (await llamar('GET', `/cohortes/${fuente}/corte?asOf=2027-06-01`, 'admin')).json();
      expect(fresco.obsoleto).toBe(false);
      expect(viejo.obsoleto).toBe(true);
    });

    it('historia se filtra por rango de fecha de corte', async () => {
      const fuente = await nuevaFuente(`FTE-B03H-${randomUUID().slice(0, 6)}`);
      for (const asOf of ['2027-01-15', '2027-04-15', '2027-08-15']) {
        await llamar('POST', '/cohortes/importar', 'admin', { sourceId: fuente, asOf, csv: CSV_VALIDO });
      }
      const todas = (await llamar('GET', `/cohortes/${fuente}/historia`, 'admin')).json();
      expect(todas.map((s: { as_of_date: string }) => s.as_of_date)).toEqual(['2027-08-15', '2027-04-15', '2027-01-15']);
      const filtradas = (await llamar('GET', `/cohortes/${fuente}/historia?desde=2027-02-01&hasta=2027-06-30`, 'admin')).json();
      expect(filtradas.map((s: { as_of_date: string }) => s.as_of_date)).toEqual(['2027-04-15']);
      const fechaMala = await llamar('GET', `/cohortes/${fuente}/historia?desde=2027-02-30`, 'admin');
      expect(fechaMala.statusCode).toBe(400);
    });

    it('export CSV neutraliza celdas con formula y no expone student_id', async () => {
      const fuente = await nuevaFuente(`=CMD${randomUUID().slice(0, 4)}`);
      await llamar('POST', '/cohortes/importar', 'admin', { sourceId: fuente, asOf: '2027-03-01', csv: CSV_VALIDO });
      const res = await llamar('GET', `/cohortes/${fuente}/corte/export.csv?asOf=2027-03-10`, 'admin');
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      const lineas = res.body.trimEnd().split('\n');
      expect(lineas[1]?.startsWith("'=CMD")).toBe(true);
      expect(res.body).not.toContain('AL-001');
    });

    it('retencion con menos de 5 elegibles no publica porcentaje (K_MINIMO)', async () => {
      const fuente = await nuevaFuente(`FTE-B03K-${randomUUID().slice(0, 6)}`);
      await llamar('POST', '/cohortes/importar', 'admin', {
        sourceId: fuente,
        asOf: '2027-03-01',
        csv: 'student_id,eligible,continues\nAL-001,1,1\nAL-002,1,0\nAL-003,1,1\n',
      });
      const b = (await llamar('GET', `/cohortes/${fuente}/corte?asOf=2027-03-01`, 'admin')).json();
      expect(b.resultado.elegibles).toBe(3);
      expect(b.resultado.porcentaje).toBeNull();
      expect(b.resultado.supresion).toBe('K_MINIMO');
    });
  });

  describe('B04 RBAC por rol y ambito de tenant en HTTP', () => {
    it('sin sesion responde 401 y roles sin gestion responden 403', async () => {
      const fuente = await nuevaFuente(`FTE-B04-${randomUUID().slice(0, 6)}`);
      expect((await llamar('POST', '/cohortes/preview', 'anonimo', { csv: CSV_VALIDO })).statusCode).toBe(401);
      for (const rol of ['docente', 'alumno'] as const) {
        expect((await llamar('POST', '/cohortes/preview', rol, { csv: CSV_VALIDO })).statusCode).toBe(403);
        expect((await llamar('POST', '/cohortes/importar', rol, { sourceId: fuente, asOf: '2027-03-01', csv: CSV_VALIDO })).statusCode).toBe(403);
        expect((await llamar('GET', `/cohortes/${fuente}/historia`, rol)).statusCode).toBe(403);
        expect((await llamar('GET', `/cohortes/${fuente}/corte?asOf=2027-03-01`, rol)).statusCode).toBe(403);
        expect((await llamar('POST', `/cohortes/snapshots/${randomUUID()}/reinicio`, rol)).statusCode).toBe(403);
      }
    });

    it('ANALISTA tiene acceso de gestion igual que ADMIN', async () => {
      const res = await llamar('POST', '/cohortes/preview', 'analista', { csv: CSV_VALIDO });
      expect(res.statusCode).toBe(200);
    });

    it('otro tenant no ve ni reinicia snapshots ajenos (404)', async () => {
      const fuente = await nuevaFuente(`FTE-B04T-${randomUUID().slice(0, 6)}`);
      const creado = (await llamar('POST', '/cohortes/importar', 'admin', { sourceId: fuente, asOf: '2027-03-01', csv: CSV_VALIDO })).json();
      const otro = await app.inject({
        method: 'GET',
        url: `${BASE_PLANNING}/cohortes/${fuente}/historia`,
        headers: { 'x-sesion-sintetica': 'adminOtro' },
      });
      expect(otro.statusCode).toBe(404);
      const reinicio = await app.inject({
        method: 'POST',
        url: `${BASE_PLANNING}/cohortes/snapshots/${creado.id}/reinicio`,
        headers: { 'x-sesion-sintetica': 'adminOtro' },
      });
      expect(reinicio.statusCode).toBe(404);
    });
  });

  describe('B05 reinicio y hash reproducible', () => {
    it('reinicio recalcula desde lo persistido y devuelve el mismo hash, de forma repetible', async () => {
      const fuente = await nuevaFuente(`FTE-B05-${randomUUID().slice(0, 6)}`);
      const creado = (await llamar('POST', '/cohortes/importar', 'admin', { sourceId: fuente, asOf: '2027-03-01', csv: CSV_VALIDO })).json();
      const r1 = (await llamar('POST', `/cohortes/snapshots/${creado.id}/reinicio`, 'admin')).json();
      const r2 = (await llamar('POST', `/cohortes/snapshots/${creado.id}/reinicio`, 'admin')).json();
      expect(r1.hash).toBe(creado.hash);
      expect(r2.hash).toBe(creado.hash);
      expect(r1.reproducible).toBe(true);
      expect(r1.resultado).toEqual(r2.resultado);
    });

    it('el hash no depende del orden de las filas del CSV', async () => {
      const invertido = 'student_id,eligible,continues\nAL-005,1,1\nAL-004,0,\nAL-003,1,1\nAL-002,1,0\nAL-001,1,1\n';
      const a = (await llamar('POST', '/cohortes/preview', 'admin', { csv: CSV_VALIDO })).json();
      const b = (await llamar('POST', '/cohortes/preview', 'admin', { csv: invertido })).json();
      expect(b.hash).toBe(a.hash);
    });

    it('si el payload persistido se altera, el reinicio responde 409 HASH_DIVERGENTE', async () => {
      const fuente = await nuevaFuente(`FTE-B05X-${randomUUID().slice(0, 6)}`);
      const creado = (await llamar('POST', '/cohortes/importar', 'admin', { sourceId: fuente, asOf: '2027-03-01', csv: CSV_VALIDO })).json();
      await pool.query(
        `update b_cohort_snapshot set payload = jsonb_set(payload, '{0,continues}', 'false'::jsonb) where id = $1`,
        [creado.id],
      );
      const res = await llamar('POST', `/cohortes/snapshots/${creado.id}/reinicio`, 'admin');
      expect(res.statusCode).toBe(409);
      expect(res.json().title).toBe('HASH_DIVERGENTE');
    });
  });
});
