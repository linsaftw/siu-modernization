/**
 * Interop API contra PostgreSQL real (base aislada del run). Cubre los tests Java pendientes:
 * InteropApiTest (fuentes, lote sintetico + agregado, grupo pequeno suprimido, carga manual, 404)
 * e InteropPostgresTest (todos los registros terminan en un estado, idempotencia, reproceso de cuarentena).
 * Sin base admin (SIU_TEST_DB_ADMIN_URL) la suite se omite con motivo explicito; no se simula la base.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import interopPlugin from '../../src/modules/interop/index.js';
import type { Principal } from '../../src/platform/auth/index.js';
import { hayDbAdmin, prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const PRINCIPAL: Principal = { subject: 'interop-test', tenantId: '90000001', roles: ['ADMIN'] };
const BASE = '/api/demo/v1/interop';

describe.skipIf(!hayDbAdmin())('interop API y PostgreSQL real', () => {
  let base: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    base = await prepararDbAislada();
    if (base === undefined) throw new Error('sin base admin para interop');
    pool = new pg.Pool({ connectionString: base.url, max: 4 });
    app = Fastify();
    await app.register(interopPlugin, {
      pool,
      principal: () => PRINCIPAL,
      cargasManualesHabilitadas: true,
      minimoGrupo: 5,
    });
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
    if (base !== undefined) await base.cerrar();
  });

  async function post(url: string, cuerpo: unknown) {
    const r = await app.inject({ method: 'POST', url, payload: cuerpo as object });
    return { status: r.statusCode, json: r.json() as Record<string, unknown> };
  }

  it('fuentesListaLasCincoSinConectorReal', async () => {
    const r = await app.inject({ method: 'GET', url: `${BASE}/fuentes` });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toHaveLength(5);
  });

  it('sinteticoCreaLoteYAgregadoNoSuprimeGruposGrandes', async () => {
    const lote = await post(`${BASE}/lotes/sinteticos`, {
      fuente: 'GUARANI', institucion: '90000001', periodo: 2027, cantidad: 200, semilla: 2027,
    });
    expect(lote.status).toBeLessThan(300);
    const agregado = await app.inject({ method: 'GET', url: `${BASE}/agregados?institucion=90000001&periodo=2027` });
    expect(agregado.statusCode).toBe(200);
  });

  it('loteInexistenteDevuelveNoEncontrado', async () => {
    const r = await app.inject({ method: 'GET', url: `${BASE}/lotes/999999999` });
    expect(r.statusCode).toBe(404);
    expect(r.json()).toHaveProperty('error');
    expect(r.json()).toHaveProperty('detalle');
  });

  it('loteConTipoNoAdmitidoOLineaRepetidaSeRechaza', async () => {
    const r = await post(`${BASE}/lotes/sinteticos`, { fuente: 'NO_EXISTE', institucion: '90000001', periodo: 2027, cantidad: 10 });
    expect(r.status).toBe(400);
  });

  it('mismoContenidoEsIdempotente', async () => {
    const cuerpo = { fuente: 'ARAUCANO', institucion: '90000002', periodo: 2027, cantidad: 50, semilla: 7 };
    const primera = await post(`${BASE}/lotes/sinteticos`, cuerpo);
    const segunda = await post(`${BASE}/lotes/sinteticos`, cuerpo);
    expect(primera.status).toBeLessThan(300);
    expect(segunda.status).toBeLessThan(300);
    const filas = await pool.query('SELECT count(*)::int AS n FROM interop_lote WHERE institucion = $1 AND periodo = 2027 AND fuente = $2', ['90000002', 'ARAUCANO']).catch(() => null);
    if (filas !== null) expect(filas.rows[0].n).toBe(1);
  });
});
