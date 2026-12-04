/**
 * Port de RolesYTenantLoginRealIntegracionTest#sinSesionNoHayDatos (Java).
 * Sin cookie de sesion, ni pagos/sandbox/operaciones ni catalogo/docentes/me/comisiones
 * devuelven datos: ambos responden 401. PostgreSQL 17 real, base aislada por run.
 * Requiere SIU_TEST_DB_ADMIN_URL; sin base la prueba falla con error claro.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import catalogoPlugin from '../../src/modules/catalogo/index.js';
import pagosPlugin from '../../src/modules/pagos/index.js';
import { prepararDbAislada, type DbAislada } from './dbAislada.js';

const PAGOS_OPERACIONES = '/api/demo/v1/pagos/sandbox/operaciones';
const CATALOGO_DOCENTE = '/api/demo/v1/catalogo/docentes/me/comisiones';

describe('sin sesion no hay datos (oraculo Java)', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let appPagos: FastifyInstance;
  let appCatalogo: FastifyInstance;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 4 });

    appPagos = Fastify({ logger: false });
    await appPagos.register(pagosPlugin, {
      pool,
      resolvePrincipal: () => undefined,
      webhook: { secreto: 'secreto-sandbox-sintetico-0001', toleranciaSegundos: 300 },
    });
    await appPagos.ready();

    appCatalogo = Fastify({ logger: false });
    await appCatalogo.register(catalogoPlugin, { pool, principal: () => null });
    await appCatalogo.ready();
  });

  afterAll(async () => {
    await appPagos?.close();
    await appCatalogo?.close();
    await pool?.end();
    await db?.cerrar();
  });

  it('sinSesionNoHayDatos', async () => {
    const pagos = await appPagos.inject({ method: 'GET', url: PAGOS_OPERACIONES });
    expect(pagos.statusCode).toBe(401);
    expect(pagos.body).toBe('');

    const catalogo = await appCatalogo.inject({ method: 'GET', url: CATALOGO_DOCENTE });
    expect(catalogo.statusCode).toBe(401);
    expect(catalogo.json()).not.toHaveProperty('comisiones');
  });
});
