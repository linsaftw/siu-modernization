/**
 * Port de RolesYTenantLoginRealIntegracionTest.java (metodos de tablero) sobre PostgreSQL real.
 * Supresion por k, RBAC de lectura y aislamiento de instituciones en /tablero/agregados.
 * Requiere SIU_TEST_DB_ADMIN_URL: la base aislada del run es obligatoria, no se simula.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import tableroPlugin from '../../src/modules/tablero/index.js';
import type { Principal } from '../../src/platform/auth/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const RUTA = '/api/demo/v1/tablero/agregados';
const ID_PROPIA = 900011;
const ID_AJENA = 900012;
const CODIGO_PROPIA = 'INST-DEMO-01';
const CODIGO_AJENA = 'INST-DEMO-02';
const K_MINIMO = 5;
const PERIODO = '2027-1';

const ANALISTA: Principal = {
  subject: 'analista.a', tenantId: String(ID_PROPIA),
  roles: ['ROLE_ANALISTA', `INSTITUCION_${ID_PROPIA}`],
};
const ADMIN_AJENO: Principal = {
  subject: 'admin.b', tenantId: String(ID_AJENA),
  roles: ['ROLE_ADMIN', `INSTITUCION_${ID_AJENA}`],
};
const DOCENTE: Principal = {
  subject: 'docente.a', tenantId: String(ID_PROPIA),
  roles: ['ROLE_DOCENTE', `INSTITUCION_${ID_PROPIA}`],
};
const ALUMNO: Principal = {
  subject: 'alumno.a', tenantId: String(ID_PROPIA),
  roles: ['ROLE_ALUMNO', `INSTITUCION_${ID_PROPIA}`],
};

interface FilaAgregada {
  readonly grupo: string | null;
  readonly poblacion: number | null;
  readonly retenidos: number | null;
  readonly suprimido: boolean;
}

describe('tablero: roles y tenant con login real (PostgreSQL real)', () => {
  let base: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let principal: Principal | null = null;

  beforeAll(async () => {
    base = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: base.url, max: 4 });
    await pool.query(
      'INSERT INTO acc_institucion (id, codigo, nombre) OVERRIDING SYSTEM VALUE VALUES ' +
        `(${ID_PROPIA}, '${CODIGO_PROPIA}', 'Propia'), (${ID_AJENA}, '${CODIGO_AJENA}', 'Ajena') ` +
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

  async function get(url: string, quien: Principal) {
    principal = quien;
    const respuesta = await app.inject({ method: 'GET', url });
    return { status: respuesta.statusCode, cuerpo: respuesta.json() as Record<string, unknown>, texto: respuesta.body };
  }

  async function sembrarRetencion(institucion: string, poblacion: number): Promise<void> {
    await pool.query('DELETE FROM tab_retencion WHERE institucion = $1', [institucion]);
    await pool.query(
      'INSERT INTO tab_retencion (institucion, carrera, cohorte, periodo, ingresantes, retenidos) VALUES ' +
        "($1, 'TST-A', '2025-1', '2027-1', $2, 30), ($1, 'TST-B', '2025-1', '2027-1', 3, 1)",
      [institucion, poblacion],
    );
  }

  it('tableroAgregadosSuprimeGruposBajoK', async () => {
    await sembrarRetencion(CODIGO_PROPIA, 40);
    const r = await get(`${RUTA}?institucion=${CODIGO_PROPIA}&periodo=${PERIODO}`, ANALISTA);
    expect(r.status).toBe(200);
    const filas = r.cuerpo['filas'] as FilaAgregada[];
    expect(filas.length).toBeGreaterThan(0);
    for (const fila of filas) {
      if (fila.suprimido) {
        expect(fila.poblacion ?? null).toBeNull();
        expect(fila.retenidos ?? null).toBeNull();
      } else {
        expect(fila.poblacion).toBeGreaterThanOrEqual(K_MINIMO);
      }
    }
  });

  it('tableroRolCruzadoRecibeProhibido', async () => {
    const url = `${RUTA}?institucion=${CODIGO_PROPIA}&periodo=${PERIODO}`;
    expect((await get(url, DOCENTE)).status).toBe(403);
    expect((await get(url, ALUMNO)).status).toBe(403);
  });

  it('tableroAgregadosNoCruzaTenantsConLoginReal', async () => {
    await sembrarRetencion(CODIGO_PROPIA, 40);
    await sembrarRetencion(CODIGO_AJENA, 777);

    const sinParametro = await get(`${RUTA}?periodo=${PERIODO}`, ANALISTA);
    expect(sinParametro.status).toBe(200);
    expect(sinParametro.texto).toContain('"poblacion":40');
    expect(sinParametro.texto).not.toContain('777');

    const ajenaParaAnalista = await get(`${RUTA}?institucion=${CODIGO_AJENA}&periodo=${PERIODO}`, ANALISTA);
    expect(ajenaParaAnalista.status).toBe(403);
    expect(ajenaParaAnalista.texto).not.toContain('777');
    expect(ajenaParaAnalista.cuerpo).not.toHaveProperty('filas');

    const propiaParaAdmin = await get(`${RUTA}?institucion=${CODIGO_PROPIA}&periodo=${PERIODO}`, ADMIN_AJENO);
    expect(propiaParaAdmin.status).toBe(403);
    expect(propiaParaAdmin.texto).not.toContain('"poblacion":40');

    const adminPropio = await get(`${RUTA}?periodo=${PERIODO}`, ADMIN_AJENO);
    expect(adminPropio.status).toBe(200);
    expect(adminPropio.texto).toContain('"poblacion":777');
    expect(adminPropio.texto).not.toContain('"poblacion":40');
  });
});
