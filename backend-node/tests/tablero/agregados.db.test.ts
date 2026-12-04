/**
 * Port de TableroAgregadosIntegracionTest a la API propia sobre PostgreSQL real (base aislada del run).
 * Cubre la resolucion de institucion desde la sesion (INSTITUCION_<id>), el rechazo de otra
 * institucion sin cifras, el filtro por carrera sin cruzar tenants y el RBAC de lectura.
 * Requiere SIU_TEST_DB_ADMIN_URL: sin base admin la suite falla con error claro; no se simula la base.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import tableroPlugin from '../../src/modules/tablero/index.js';
import type { Principal } from '../../src/platform/auth/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const RUTA = '/api/demo/v1/tablero/agregados';

interface FilaAgregada {
  readonly grupo: string | null;
  readonly poblacion: number | null;
  readonly retenidos: number | null;
  readonly suprimido: boolean;
}

function sesionDe(roles: readonly string[]): Principal {
  return { subject: 'tablero-test', tenantId: '900001', roles };
}

describe('tablero agregados: sesion, institucion y roles', () => {
  let base: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let principal: Principal | null = null;

  beforeAll(async () => {
    base = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: base.url, max: 4 });
    await pool.query(
      'INSERT INTO acc_institucion (id, codigo, nombre) OVERRIDING SYSTEM VALUE VALUES ' +
        "(900001, 'INST-AG-1', 'Tenant de prueba 1'), (900002, 'INST-AG-2', 'Tenant de prueba 2') " +
        'ON CONFLICT (codigo) DO NOTHING',
    );
    await pool.query('DELETE FROM tab_retencion');
    await pool.query(
      'INSERT INTO tab_retencion (institucion, carrera, cohorte, periodo, ingresantes, retenidos) VALUES ' +
        "('INST-AG-1', 'TDS', '2025-1', '2027-1', 40, 30)," +
        "('INST-AG-1', 'TDS', '2025-2', '2027-1', 10, 5)," +
        "('INST-AG-1', 'LCD', '2025-1', '2027-1', 3, 1)," +
        "('INST-AG-2', 'TDS', '2025-1', '2027-1', 900, 800)",
    );
    app = Fastify();
    await app.register(tableroPlugin, { db: pool, principal: () => principal });
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
    if (base !== undefined) await base.cerrar();
  });

  async function get(url: string, roles: readonly string[]) {
    principal = sesionDe(roles);
    const respuesta = await app.inject({ method: 'GET', url });
    return { status: respuesta.statusCode, cuerpo: respuesta.json() as Record<string, unknown> };
  }

  function filas(cuerpo: Record<string, unknown>): FilaAgregada[] {
    return cuerpo['filas'] as FilaAgregada[];
  }

  it('institucionIgualALaDeSesionSeAceptaYNoCambiaElResultado', async () => {
    const r = await get(`${RUTA}?institucion=INST-AG-1&periodo=2027-1`, [
      'ROLE_ANALISTA',
      'INSTITUCION_900001',
    ]);
    expect(r.status).toBe(200);
    expect(filas(r.cuerpo)).toHaveLength(2);
    expect(filas(r.cuerpo)[1]?.poblacion).toBe(50);
  });

  it('institucionAjenaRespondeProhibidoSinCifras', async () => {
    const r = await get(`${RUTA}?institucion=INST-AG-2&periodo=2027-1`, [
      'ROLE_ANALISTA',
      'INSTITUCION_900001',
    ]);
    expect(r.status).toBe(403);
    expect(r.cuerpo).not.toHaveProperty('filas');
  });

  it('filtraPorCarreraYNuncaCruzaInstituciones', async () => {
    const propia = await get(`${RUTA}?periodo=2027-1&carrera=TDS`, ['ROLE_ADMIN', 'INSTITUCION_900002']);
    expect(propia.status).toBe(200);
    expect(filas(propia.cuerpo)).toHaveLength(1);
    expect(filas(propia.cuerpo)[0]?.poblacion).toBe(900);

    const ajena = await get(`${RUTA}?institucion=INST-AG-1&periodo=2027-1`, [
      'ROLE_ADMIN',
      'INSTITUCION_900002',
    ]);
    expect(ajena.status).toBe(403);
  });

  it('analistaSinInstitucionEnLaSesionRecibeProhibido', async () => {
    const r = await get(`${RUTA}?periodo=2027-1`, ['ROLE_ANALISTA']);
    expect(r.status).toBe(403);
  });

  it('institucionDeSesionInexistenteRecibeProhibido', async () => {
    const r = await get(`${RUTA}?periodo=2027-1`, ['ROLE_ANALISTA', 'INSTITUCION_999999']);
    expect(r.status).toBe(403);
  });

  it('rolSinLecturaRecibeProhibido', async () => {
    const r = await get(`${RUTA}?periodo=2027-1`, ['ROLE_ALUMNO', 'INSTITUCION_900001']);
    expect(r.status).toBe(403);
  });
});
