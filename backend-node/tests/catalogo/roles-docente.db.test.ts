import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import catalogoPlugin from '../../src/modules/catalogo/index.js';
import { sembrarCatalogoDocenteDemo } from '../../src/modules/catalogo/semilla.js';
import type { Principal } from '../../src/platform/auth/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

describe('roles docentes del catalogo (oraculo Java)', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let principal: Principal;
  const ruta = '/api/demo/v1/catalogo/docentes/me/comisiones';

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 4 });
    await sembrarCatalogoDocenteDemo(pool);
    app = Fastify({ logger: false });
    await app.register(catalogoPlugin, { pool, principal: () => principal });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
  });

  it('catalogoDocenteVeSoloSusComisionesConLoginReal', async () => {
    const propias = await pool.query<{ total: number }>(
      "SELECT count(*)::int AS total FROM catalogo_comision WHERE docente_usuario = 'docente.a'",
    );
    const total = propias.rows[0]?.total ?? 0;
    expect(total).toBeGreaterThan(0);
    principal = { subject: 'docente.a', tenantId: '90000001', roles: ['ROLE_DOCENTE'] };
    const respuesta = await app.inject({ method: 'GET', url: ruta });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json().comisiones).toHaveLength(total);
  });

  it('catalogoRolCruzadoRecibeProhibido', async () => {
    for (const [usuario, rol] of [
      ['alumno.a', 'ROLE_ALUMNO'],
      ['admin.a', 'ROLE_ADMIN'],
      ['analista.a', 'ROLE_ANALISTA'],
    ] as const) {
      principal = { subject: usuario, tenantId: '90000001', roles: [rol] };
      const respuesta = await app.inject({ method: 'GET', url: ruta });
      expect(respuesta.statusCode, `${usuario} no debe ver comisiones docentes`).toBe(403);
    }
  });
});
