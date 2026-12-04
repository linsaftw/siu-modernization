/**
 * Port de TableroIntegracionTest (Java) a la API propia sobre PostgreSQL real (base aislada del run).
 * Cubre RBAC de lectura, institucion ajena sin cifras y diccionario de supresion.
 * Requiere SIU_TEST_DB_ADMIN_URL: sin base admin la suite falla con error claro; no se simula la base.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import tableroPlugin from '../../src/modules/tablero/index.js';
import type { Principal } from '../../src/platform/auth/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const BASE = '/api/demo/v1/tablero';

const ANALISTA = ['ROLE_ANALISTA', 'INSTITUCION_900011'];
const DOCENTE = ['ROLE_DOCENTE', 'INSTITUCION_900011'];
const ALUMNO = ['ROLE_ALUMNO', 'INSTITUCION_900011'];

function sesionDe(roles: readonly string[]): Principal {
  return { subject: 'tablero-seguridad-test', tenantId: '900011', roles };
}

describe('tablero integracion: roles, institucion y diccionario', () => {
  let base: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let principal: Principal | null = null;

  beforeAll(async () => {
    base = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: base.url, max: 4 });
    // Ids fijos como en el Java: sin la fila, un 403 podria venir de una sesion sin institucion.
    await pool.query(
      'INSERT INTO acc_institucion (id, codigo, nombre) OVERRIDING SYSTEM VALUE VALUES ' +
        "(900011, 'INST-DEMO-01', 'Tenant demo 1'), (900012, 'INST-DEMO-02', 'Tenant demo 2') " +
        'ON CONFLICT (codigo) DO NOTHING',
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

  it('rolDocenteNoLeeAgregados', async () => {
    const r = await get(`${BASE}/oferta?institucion=INST-DEMO-01&periodo=2027-1`, DOCENTE);
    expect(r.status).toBe(403);
  });

  it('diccionarioPublicaKMinimoYCampos', async () => {
    const r = await get(`${BASE}/diccionario`, ANALISTA);
    expect(r.status).toBe(200);
    expect(r.cuerpo['kMinimoNormativo']).toBe(5);
    expect(r.cuerpo['kActual']).toBe(5);
    expect(Array.isArray(r.cuerpo['campos'])).toBe(true);

    const filtrado = await get(`${BASE}/diccionario?indicador=retencion`, ANALISTA);
    expect(filtrado.status).toBe(200);
    const campos = filtrado.cuerpo['campos'] as Array<{ indicador: string }>;
    expect(campos[0]?.indicador).toBe('retencion');
  });

  it('parametroInstitucionAjenaSeRechazaConProhibido', async () => {
    const oferta = await get(`${BASE}/oferta?institucion=INST-DEMO-02&periodo=2027-1`, ANALISTA);
    expect(oferta.status).toBe(403);
    expect(oferta.cuerpo).not.toHaveProperty('filas');

    const csv = await get(`${BASE}/oferta/export.csv?institucion=INST-DEMO-02&periodo=2027-1`, ANALISTA);
    expect(csv.status).toBe(403);
  });

  it('rolAlumnoNoLeeIndicadores', async () => {
    const r = await get(`${BASE}/oferta?institucion=INST-DEMO-01&periodo=2027-1`, ALUMNO);
    expect(r.status).toBe(403);
  });

  it('rolAlumnoNoLeeAgregadosNiExportaCsv', async () => {
    const agregados = await get(`${BASE}/agregados?institucion=INST-DEMO-01&periodo=2027-1`, ALUMNO);
    expect(agregados.status).toBe(403);
    const csv = await get(`${BASE}/oferta/export.csv?institucion=INST-DEMO-01&periodo=2027-1`, ALUMNO);
    expect(csv.status).toBe(403);
  });

  it('rolDocenteNoLeeAgregadosNiExportaCsv', async () => {
    const agregados = await get(`${BASE}/agregados?institucion=INST-DEMO-01&periodo=2027-1`, DOCENTE);
    expect(agregados.status).toBe(403);
    const csv = await get(`${BASE}/oferta/export.csv?institucion=INST-DEMO-01&periodo=2027-1`, DOCENTE);
    expect(csv.status).toBe(403);
  });
});
