/**
 * B05 reinicio: dos criterios separados (la definicion del usuario sigue PENDIENTE, ver docs/qa/MATRIZ-BCD-B2.md).
 *  (1) Reinicio de proceso: el snapshot persistido sobrevive al cierre de la app y del pool; tras reabrir
 *      un proceso nuevo (pool y app nuevos contra la misma base) el reinicio devuelve el mismo hash y resultado.
 *  (2) Re-ejecucion determinista: la misma entrada, en distinto orden de filas y en importaciones distintas,
 *      produce el mismo hash y el mismo resultado de reinicio.
 * PostgreSQL real de la base aislada del run (DATABASE_URL). Sin mocks de la base.
 */
import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import type { PrincipalAcceso, Rol } from '../../src/platform/auth/principal.js';
import { createPool } from '../../src/platform/db/pool.js';
import planningPlugin, { BASE_PLANNING } from '../../src/modules/planning/index.js';
import { crearFuente } from '../../src/modules/planning/repositorio.js';
import { testConfig } from '../helpers/config.js';

const url = process.env['DATABASE_URL'];
if (url === undefined || url === '') {
  throw new Error('Falta DATABASE_URL: B05 reinicio requiere la base aislada del run.');
}
const cfg = testConfig();

const CSV_VALIDO = 'student_id,eligible,continues\nAL-001,1,1\nAL-002,1,0\nAL-003,1,1\nAL-004,0,\nAL-005,1,1\n';
const CSV_INVERTIDO = 'student_id,eligible,continues\nAL-005,1,1\nAL-004,0,\nAL-003,1,1\nAL-002,1,0\nAL-001,1,1\n';

function sesion(rol: Rol): PrincipalAcceso {
  return { id: 101, institucionId: 1, usuario: `${rol.toLowerCase()}-b05`, rol, institucionCodigo: 'INST-SINT-1' };
}

/** Arranca un "proceso": pool propio y app Fastify propia contra la misma base. */
async function arrancar(): Promise<{ app: FastifyInstance; pool: ReturnType<typeof createPool> }> {
  const pool = createPool({ ...cfg.database, url: url as string, poolMax: 2 });
  const app = Fastify({ logger: false });
  await app.register(planningPlugin, {
    pool,
    resolvePrincipal: (request: FastifyRequest) => {
      const clave = request.headers['x-sesion-sintetica'];
      return clave === 'admin' ? sesion('ADMIN') : undefined;
    },
  });
  await app.ready();
  return { app, pool };
}

async function apagar(p: { app: FastifyInstance; pool: ReturnType<typeof createPool> }): Promise<void> {
  await p.app.close();
  await p.pool.end();
}

async function post(app: FastifyInstance, ruta: string, cuerpo?: unknown) {
  const res = await app.inject({
    method: 'POST',
    url: `${BASE_PLANNING}${ruta}`,
    headers: { 'x-sesion-sintetica': 'admin' },
    ...(cuerpo === undefined ? {} : { payload: cuerpo as Record<string, unknown> }),
  });
  return { statusCode: res.statusCode, json: () => res.json() as any };
}

async function nuevaFuente(pool: ReturnType<typeof createPool>, code: string): Promise<string> {
  const id = randomUUID();
  await crearFuente(pool, id, { tenantId: '1', code, kind: 'CSV', description: 'cohorte sintetica', staleAfterDays: 30 });
  return id;
}

describe('B05 criterio 1: reinicio de proceso con persistencia', () => {
  it('el snapshot persistido sobrevive al cierre de app y pool y el reinicio en proceso nuevo reproduce hash y resultado', async () => {
    const antes = await arrancar();
    const fuente = await nuevaFuente(antes.pool, `FTE-B05R-${randomUUID().slice(0, 6)}`);
    const importado = (await post(antes.app, '/cohortes/importar', { sourceId: fuente, asOf: '2027-03-01', csv: CSV_VALIDO })).json();
    const reinicioAntes = (await post(antes.app, `/cohortes/snapshots/${importado.id}/reinicio`)).json();
    expect(reinicioAntes.hash).toBe(importado.hash);
    await apagar(antes);

    // Proceso nuevo: pool y app recien creados, sin estado en memoria del anterior.
    const despues = await arrancar();
    try {
      const res = await post(despues.app, `/cohortes/snapshots/${importado.id}/reinicio`);
      expect(res.statusCode).toBe(200);
      const reinicioDespues = res.json();
      expect(reinicioDespues.hash).toBe(importado.hash);
      expect(reinicioDespues.reproducible).toBe(true);
      expect(reinicioDespues.resultado).toEqual(reinicioAntes.resultado);
    } finally {
      await apagar(despues);
    }
  });
});

describe('B05 criterio 2: re-ejecucion determinista con misma entrada', () => {
  it('misma entrada en distinto orden y en importaciones distintas da el mismo hash y el mismo resultado de reinicio', async () => {
    const p = await arrancar();
    try {
      const fuenteA = await nuevaFuente(p.pool, `FTE-B05D-${randomUUID().slice(0, 6)}`);
      const fuenteB = await nuevaFuente(p.pool, `FTE-B05E-${randomUUID().slice(0, 6)}`);
      const a = (await post(p.app, '/cohortes/importar', { sourceId: fuenteA, asOf: '2027-03-01', csv: CSV_VALIDO })).json();
      const b = (await post(p.app, '/cohortes/importar', { sourceId: fuenteB, asOf: '2027-03-01', csv: CSV_INVERTIDO })).json();
      expect(b.hash).toBe(a.hash);
      const ra = (await post(p.app, `/cohortes/snapshots/${a.id}/reinicio`)).json();
      const rb = (await post(p.app, `/cohortes/snapshots/${b.id}/reinicio`)).json();
      const ra2 = (await post(p.app, `/cohortes/snapshots/${a.id}/reinicio`)).json();
      expect(rb.hash).toBe(ra.hash);
      expect(rb.resultado).toEqual(ra.resultado);
      expect(ra2.resultado).toEqual(ra.resultado);
    } finally {
      await apagar(p);
    }
  });
});
