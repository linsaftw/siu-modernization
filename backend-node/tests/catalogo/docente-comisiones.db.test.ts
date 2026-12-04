import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import catalogoPlugin from '../../src/modules/catalogo/index.js';
import type { Principal } from '../../src/platform/auth/index.js';
import { sembrarCatalogoDocenteDemo } from '../../src/modules/catalogo/semilla.js';
import { createPool } from '../../src/platform/db/pool.js';
import { testConfig } from '../helpers/config.js';

const url = process.env['DATABASE_URL'] ?? process.env['SIU_TEST_DB_ADMIN_URL'];
if (!url) throw new Error('Falta DATABASE_URL o SIU_TEST_DB_ADMIN_URL: requiere PostgreSQL real.');

describe('comisiones propias del docente contra PostgreSQL real', () => {
  let pool: pg.Pool;
  let app: FastifyInstance;
  let principal: Principal;

  beforeAll(async () => {
    pool = createPool({ ...testConfig().database, url, poolMax: 8 });
    await sembrarCatalogoDocenteDemo(pool);
    app = Fastify();
    await app.register(catalogoPlugin, { pool, principal: () => principal });
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
  });

  const ruta = '/api/demo/v1/catalogo/docentes/me/comisiones';

  it('docenteVeSoloSusComisionesConCamposDeOferta', async () => {
    const resultado = await pool.query<{ total: number }>(
      "SELECT count(*)::int AS total FROM catalogo_comision WHERE docente_usuario = 'docente.a'",
    );
    const total = resultado.rows[0]?.total ?? 0;
    expect(total).toBeGreaterThan(0);
    principal = { subject: 'docente.a', tenantId: '90000001', roles: ['ROLE_DOCENTE'] };
    const respuesta = await app.inject({ method: 'GET', url: ruta });
    expect(respuesta.statusCode).toBe(200);
    const comisiones = respuesta.json().comisiones as Record<string, unknown>[];
    expect(comisiones).toHaveLength(total);
    expect(comisiones[0]).toMatchObject({
      id: expect.any(String),
      materia: expect.any(String),
      turno: expect.any(String),
      cupo: expect.any(Number),
      inscriptos: expect.any(Number),
      correlativas: expect.any(Array),
    });
  });

  it('docenteSinComisionesRecibeListaVacia', async () => {
    principal = { subject: 'docente.sin-oferta', tenantId: '90000001', roles: ['ROLE_DOCENTE'] };
    const respuesta = await app.inject({ method: 'GET', url: ruta });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json().comisiones).toEqual([]);
  });

  it('rolNoDocenteRecibeProhibido', async () => {
    for (const rol of ['ROLE_ALUMNO', 'ROLE_ADMIN']) {
      principal = { subject: rol === 'ROLE_ADMIN' ? 'admin.a' : 'alumno.a', tenantId: '90000001', roles: [rol] };
      const respuesta = await app.inject({ method: 'GET', url: ruta });
      expect(respuesta.statusCode).toBe(403);
    }
  });
});
