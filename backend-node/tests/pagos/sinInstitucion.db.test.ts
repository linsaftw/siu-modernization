/**
 * Sesion con rol administrativo SIN autoridad INSTITUCION_<id> (tenant ausente): 403 INSTITUCION_AUSENTE.
 * Port de PagosSinInstitucionIntegracionTest.java, sobre PostgreSQL real aislado por run.
 * Requiere SIU_TEST_DB_ADMIN_URL: sin base de test la suite falla con error claro.
 */
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pagosPlugin from '../../src/modules/pagos/index.js';
import type { PrincipalAcceso, Rol } from '../../src/platform/auth/principal.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const CABECERA_SESION = 'x-test-sesion';
const SECRETO = 'secreto-sandbox-sintetico-0001';

/** Tenant ausente: la sesion trae rol administrativo pero ninguna institucion. */
function sinTenant(rol: Rol, usuario: string): PrincipalAcceso {
  return {
    id: 90,
    institucionId: undefined as unknown as number,
    usuario,
    rol,
    institucionCodigo: '',
  };
}

const USUARIOS: Record<string, PrincipalAcceso> = {
  adminSinTenant: sinTenant('ADMIN', 'sin-tenant-admin'),
  analistaSinTenant: sinTenant('ANALISTA', 'sin-tenant-analista'),
};

describe('pagos sin institucion en la sesion', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 4 });
    app = Fastify({ logger: false });
    await app.register(pagosPlugin, {
      pool,
      resolvePrincipal: (request: FastifyRequest) => {
        const nombre = request.headers[CABECERA_SESION];
        return typeof nombre === 'string' ? USUARIOS[nombre] : undefined;
      },
      webhook: { secreto: SECRETO, toleranciaSegundos: 300 },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
  });

  it('adminSinTenantRecibeProhibidoEnOperaciones', async () => {
    const r = await app.inject({
      method: 'GET',
      url: '/api/demo/v1/pagos/sandbox/operaciones',
      headers: { [CABECERA_SESION]: 'adminSinTenant' },
    });
    expect(r.statusCode).toBe(403);
    expect(r.json<{ codigo: string }>().codigo).toBe('INSTITUCION_AUSENTE');
  });

  it('analistaSinTenantRecibeProhibidoEnAsientos', async () => {
    const r = await app.inject({
      method: 'GET',
      url: '/api/demo/v1/pagos/sandbox/asientos',
      headers: { [CABECERA_SESION]: 'analistaSinTenant' },
    });
    expect(r.statusCode).toBe(403);
    expect(r.json<{ codigo: string }>().codigo).toBe('INSTITUCION_AUSENTE');
  });
});
