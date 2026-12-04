/**
 * B04 (ETag / If-Match / estados, con DB real) y B05 (medicion manual vs asistido, ahorro negativo).
 * Usa PostgreSQL real de la base aislada creada por globalSetup (DATABASE_URL). Sin mocks de la base.
 */
import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/platform/db/pool.js';
import type { PrincipalAcceso } from '../../src/platform/auth/principal.js';
import planningPlugin from '../../src/modules/planning/index.js';
import {
  cambiarEstadoDefinicion,
  crearDefinicion,
  crearFuente,
  registrarMedicion,
} from '../../src/modules/planning/repositorio.js';
import { ConflictoRevision } from '../../src/modules/planning/repositorio.js';
import { testConfig } from '../helpers/config.js';
import { randomUUID } from 'node:crypto';

const url = process.env['DATABASE_URL'];
const TENANT = 1;
const ADMIN: PrincipalAcceso = {
  id: 7,
  institucionId: TENANT,
  usuario: 'admin-sintetico',
  rol: 'ADMIN',
  institucionCodigo: 'INST-SINT-A',
};

const cfg = testConfig();
const pool = createPool({ ...cfg.database, url: url ?? cfg.database.url, poolMax: 4 });
const tenantId = String(TENANT);

if (url === undefined || url === '') {
  throw new Error('Falta DATABASE_URL: planning con DB real (B04/B05) requiere PostgreSQL 17.');
}

describe('planning con DB real (B04/B05)', () => {
  let sourceId = '';
  let definicionId = '';

  beforeAll(async () => {
    sourceId = randomUUID();
    await crearFuente(pool, sourceId, {
      tenantId,
      code: `FTE-${sourceId.slice(0, 8)}`,
      kind: 'CSV',
      description: 'fuente sintetica',
      staleAfterDays: 30,
    });
    definicionId = randomUUID();
    await crearDefinicion(pool, definicionId, {
      tenantId,
      code: `RET-${definicionId.slice(0, 8)}`,
      name: 'Retencion sintetica',
      description: 'prueba',
      sourceId,
      lineage: 'cohorte sintetica 2027',
      targetValue: null,
      targetUnit: null,
      dueDate: null,
      ownerRole: null,
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  describe('B05 medicion', () => {
    it('ahorro = base - real - retrabajo (60 - 40 - 5 = 15,00)', async () => {
      const m = await registrarMedicion(pool, randomUUID(), {
        tenantId,
        processCode: 'PROC-RET',
        actorRole: 'AUTHOR',
        mode: 'ASSISTED',
        baselineMinutes: '60',
        actualMinutes: '40',
        reworkMinutes: '5',
      });
      expect(m.saved_minutes).toBe('15.00');
    });

    it('ahorro negativo se persiste y se muestra tal cual (30 - 50 - 0 = -20,00)', async () => {
      const m = await registrarMedicion(pool, randomUUID(), {
        tenantId,
        processCode: 'PROC-RET',
        actorRole: 'REVIEWER',
        mode: 'ASSISTED',
        baselineMinutes: '30',
        actualMinutes: '50',
        reworkMinutes: '0',
      });
      expect(m.saved_minutes).toBe('-20.00');
    });

    it('manual y asistido de todos los actores se registran por separado', async () => {
      const roles = ['SOURCE_STEWARD', 'AUTHOR', 'REVIEWER', 'VIEWER', 'TENANT_ADMIN'] as const;
      for (const actorRole of roles) {
        for (const mode of ['MANUAL', 'ASSISTED'] as const) {
          const m = await registrarMedicion(pool, randomUUID(), {
            tenantId,
            processCode: 'PROC-ACTORES',
            actorRole,
            mode,
            baselineMinutes: '10',
            actualMinutes: '4',
            reworkMinutes: '1',
          });
          expect(m.saved_minutes).toBe('5.00');
        }
      }
    });
  });

  describe('B04 estados y revision optimista', () => {
    it('revision inicial 1 y cambio con revision correcta incrementa a 2', async () => {
      const r = await cambiarEstadoDefinicion(pool, tenantId, definicionId, 1, 'ACTIVE');
      expect(r.revision).toBe(2);
      expect(r.status).toBe('ACTIVE');
    });

    it('revision vieja (If-Match desactualizado) lanza ConflictoRevision (412 en HTTP)', async () => {
      await expect(cambiarEstadoDefinicion(pool, tenantId, definicionId, 1, 'RETIRED')).rejects.toBeInstanceOf(
        ConflictoRevision,
      );
    });

    it('la revision no cambia tras el conflicto', async () => {
      const r = await cambiarEstadoDefinicion(pool, tenantId, definicionId, 2, 'RETIRED');
      expect(r.revision).toBe(3);
    });

    it('otro tenant no puede tocar la definicion (cross-tenant: conflicto)', async () => {
      await expect(cambiarEstadoDefinicion(pool, 'otro-tenant', definicionId, 3, 'DRAFT')).rejects.toBeInstanceOf(
        ConflictoRevision,
      );
    });
  });

  describe('B04 HTTP: ETag, If-Match, 428/400/412', () => {
    const app = Fastify();
    beforeAll(async () => {
      await app.register(planningPlugin, { pool, resolvePrincipal: () => ADMIN });
      await app.ready();
    });
    afterAll(async () => {
      await app.close();
    });

    it('PATCH sin If-Match responde 428', async () => {
      const res = await app.inject({
        method: 'PATCH',
        url: `/api/demo/v1/planning/definiciones/${definicionId}/estado`,
        payload: { estado: 'DRAFT' },
      });
      expect(res.statusCode).toBe(428);
      expect(res.headers['content-type']).toContain('application/problem+json');
    });

    it('PATCH con If-Match mal formado responde 400', async () => {
      const res = await app.inject({
        method: 'PATCH',
        url: `/api/demo/v1/planning/definiciones/${definicionId}/estado`,
        headers: { 'if-match': 'abc' },
        payload: { estado: 'DRAFT' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('PATCH con If-Match viejo responde 412 y PATCH con el vigente responde 200 con ETag nuevo', async () => {
      const url = `/api/demo/v1/planning/definiciones/${definicionId}/estado`;
      const viejo = await app.inject({ method: 'PATCH', url, headers: { 'if-match': '"1"' }, payload: { estado: 'DRAFT' } });
      expect(viejo.statusCode).toBe(412);
      const vigente = await app.inject({ method: 'PATCH', url, headers: { 'if-match': '"3"' }, payload: { estado: 'DRAFT' } });
      expect(vigente.statusCode).toBe(200);
      expect(vigente.headers['etag']).toBe('"4"');
    });
  });
});
