/**
 * B02 por HTTP real: cargar una cohorte con datos UNKNOWN (continues vacio) y distinguirlos.
 * Criterio literal de la matriz: "Cargar cohorte y distinguir datos desconocidos".
 * Datos sinteticos, PostgreSQL real de la base aislada del run (DATABASE_URL). Sin mocks de la base.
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

// 6 elegibles (denominador 6, >= K_SUPRESION): 3 continuan, 1 no continua, 2 UNKNOWN en elegibles.
// 2 no elegibles: uno con continues UNKNOWN (no debe contar como desconocido) y otro con continues=1.
const CSV_UNKNOWN = [
  'student_id,eligible,continues',
  'AL-001,1,1',
  'AL-002,1,0',
  'AL-003,1,1',
  'AL-004,1,',
  'AL-005,1,1',
  'AL-006,1,',
  'AL-007,0,',
  'AL-008,0,1',
  '',
].join('\n');

function sesion(rol: Rol, institucionId = 1): PrincipalAcceso {
  return { id: 100 + institucionId, institucionId, usuario: `${rol.toLowerCase()}-sint-${institucionId}`, rol, institucionCodigo: `INST-SINT-${institucionId}` };
}

const SESIONES: Record<string, PrincipalAcceso> = { admin: sesion('ADMIN') };

let app: FastifyInstance;

async function llamar(metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown) {
  const headers: Record<string, string> = { 'x-sesion-sintetica': 'admin' };
  const opciones = { method: metodo, url: `${BASE_PLANNING}${ruta}`, headers };
  const res = await app.inject(cuerpo === undefined ? opciones : { ...opciones, payload: cuerpo as Record<string, unknown> });
  return res as unknown as { statusCode: number; body: string; json: () => any };
}

describe('B02 cohorte por HTTP: datos UNKNOWN distinguidos del denominador', () => {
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

  it('importar cohorte con UNKNOWN: denominador explicito, desconocidos aparte, sin porcentaje y persistidos', async () => {
    const fuente = randomUUID();
    await crearFuente(pool, fuente, { tenantId: '1', code: `FTE-B02-${fuente.slice(0, 6)}`, kind: 'CSV', description: 'cohorte sintetica B02', staleAfterDays: 30 });

    const imp = await llamar('POST', '/cohortes/importar', { sourceId: fuente, asOf: '2027-03-01', csv: CSV_UNKNOWN });
    expect(imp.statusCode).toBe(201);
    const r = imp.json();
    expect(r.rowCount).toBe(8);
    expect(r.resultado.elegibles).toBe(6);
    expect(r.resultado.continuan).toBe(3);
    expect(r.resultado.noContinuan).toBe(1);
    expect(r.resultado.desconocidos).toBe(2);
    expect(r.resultado.estado).toBe('NEEDS_DATA');
    expect(r.resultado.porcentaje).toBeNull();
    expect(r.resultado.ratio).toBeNull();

    // La persistencia conserva el UNKNOWN: el corte as-of recalcula la misma vista desde el snapshot.
    const corte = await llamar('GET', `/cohortes/${fuente}/corte?asOf=2027-03-01`);
    expect(corte.statusCode).toBe(200);
    const c = corte.json();
    expect(c.snapshot.rowCount).toBe(8);
    expect(c.snapshot.hash).toBe(r.hash);
    expect(c.resultado.elegibles).toBe(6);
    expect(c.resultado.desconocidos).toBe(2);
    expect(c.resultado.continuan).toBe(3);
    expect(c.resultado.estado).toBe('NEEDS_DATA');
    expect(c.resultado.porcentaje).toBeNull();
  });
});
