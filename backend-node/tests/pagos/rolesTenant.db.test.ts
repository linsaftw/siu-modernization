/**
 * Port de RolesYTenantLoginRealIntegracionTest.java (metodos de pagos) sobre PostgreSQL real.
 * Admin y analista ven solo las operaciones de su institucion; los roles cruzados reciben 403.
 * Requiere SIU_TEST_DB_ADMIN_URL: la base aislada del run es obligatoria, no se simula.
 */
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pagosPlugin from '../../src/modules/pagos/index.js';
import { ServicioPagos } from '../../src/modules/pagos/servicio.js';
import type { PrincipalAcceso } from '../../src/platform/auth/principal.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const OPERACIONES = '/api/demo/v1/pagos/sandbox/operaciones';
const ASIENTOS = '/api/demo/v1/pagos/sandbox/asientos';
const CODIGO_A = 'UNIV-DEMO-A';
const CODIGO_B = 'UNIV-DEMO-B';
const CABECERA_SESION = 'x-test-sesion';

describe('pagos: roles y tenant con login real (PostgreSQL real)', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let idA: number;
  let idB: number;
  let usuarios: Record<string, PrincipalAcceso>;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 8 });
    await pool.query(
      "INSERT INTO acc_institucion (codigo, nombre) VALUES ($1, 'Sintetica A'), ($2, 'Sintetica B') " +
        'ON CONFLICT (codigo) DO NOTHING',
      [CODIGO_A, CODIGO_B],
    );
    idA = Number((await pool.query<{ id: string }>(
      'SELECT id::text AS id FROM acc_institucion WHERE codigo = $1', [CODIGO_A])).rows[0]!.id);
    idB = Number((await pool.query<{ id: string }>(
      'SELECT id::text AS id FROM acc_institucion WHERE codigo = $1', [CODIGO_B])).rows[0]!.id);
    await new ServicioPagos(pool).sembrarDemo();

    usuarios = {
      adminA: { id: 3, institucionId: idA, usuario: 'admin.a', rol: 'ADMIN', institucionCodigo: CODIGO_A },
      analistaA: { id: 5, institucionId: idA, usuario: 'analista.a', rol: 'ANALISTA', institucionCodigo: CODIGO_A },
      adminB: { id: 4, institucionId: idB, usuario: 'admin.b', rol: 'ADMIN', institucionCodigo: CODIGO_B },
      docenteA: { id: 7, institucionId: idA, usuario: 'docente.a', rol: 'DOCENTE', institucionCodigo: CODIGO_A },
      alumnoA: { id: 11, institucionId: idA, usuario: 'alumno.a', rol: 'ALUMNO', institucionCodigo: CODIGO_A },
      alumnoB: { id: 12, institucionId: idB, usuario: 'alumno.b', rol: 'ALUMNO', institucionCodigo: CODIGO_B },
    };
    app = Fastify({ logger: false });
    await app.register(pagosPlugin, {
      pool,
      resolvePrincipal: (request: FastifyRequest) => {
        const nombre = request.headers[CABECERA_SESION];
        return typeof nombre === 'string' ? usuarios[nombre] : undefined;
      },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
  });

  function get(url: string, sesion?: string) {
    return app.inject({
      method: 'GET',
      url,
      headers: sesion === undefined ? {} : { [CABECERA_SESION]: sesion },
    });
  }

  async function referenciasDe(codigo: string): Promise<string[]> {
    const filas = await pool.query<{ referencia: string }>(
      'SELECT referencia FROM pago_orden WHERE institucion_codigo = $1', [codigo]);
    return filas.rows.map((f) => f.referencia);
  }

  it('pagosAdminYAnalistaVenSoloSuInstitucion', async () => {
    const esperadas = new Set(await referenciasDe(CODIGO_A));
    expect(esperadas.size).toBeGreaterThan(0);
    for (const nombre of ['adminA', 'analistaA']) {
      const r = await get(OPERACIONES, nombre);
      expect(r.statusCode).toBe(200);
      const recibidas = new Set(r.json<{ operaciones: { referencia: string }[] }>()
        .operaciones.map((o) => o.referencia));
      expect(recibidas).toEqual(esperadas);
      expect((await get(ASIENTOS, nombre)).statusCode).toBe(200);
    }
  });

  it('pagosAdminDeOtraInstitucionNoVeOperacionesAjenas', async () => {
    expect(CODIGO_A).not.toBe(CODIGO_B);
    const refsDeA = await referenciasDe(CODIGO_A);
    expect(refsDeA.length).toBeGreaterThan(0);
    const r = await get(OPERACIONES, 'adminB');
    expect(r.statusCode).toBe(200);
    const recibidas = r.json<{ operaciones: { referencia: string }[] }>().operaciones;
    for (const op of recibidas) {
      expect(refsDeA).not.toContain(op.referencia);
    }
  });

  it('pagosRolCruzadoRecibeProhibido', async () => {
    for (const nombre of ['docenteA', 'alumnoA', 'alumnoB']) {
      expect((await get(OPERACIONES, nombre)).statusCode).toBe(403);
      expect((await get(ASIENTOS, nombre)).statusCode).toBe(403);
    }
  });
});
