import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/platform/db/pool.js';
import { ServicioInscripcion } from '../../src/modules/inscripcion/servicio.js';
import { alumno, contar, crearOferta, cupoOcupado, nuevaInstitucion } from './db.js';
import type pg from 'pg';

const URL_DB = process.env['DATABASE_URL'] ?? process.env['SIU_TEST_DB_ADMIN_URL'];

describe('invariantes de inscripcion (PostgreSQL real)', () => {
  let pool: pg.Pool;
  let servicio: ServicioInscripcion;
  beforeAll(() => {
    if (URL_DB === undefined) throw new Error('DATABASE_URL o SIU_TEST_DB_ADMIN_URL requerido');
    pool = createPool({ url: URL_DB, poolMax: 5, idleTimeoutMs: 1_000, connectionTimeoutMs: 5_000, statementTimeoutMs: 15_000 });
    servicio = new ServicioInscripcion(pool);
  });
  afterAll(async () => { await pool.end(); });

  it('auditoriaNoAdmiteUpdateDeleteNiTruncate', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OF-AU', 2, 0);
    await servicio.inscribir(alumno(inst, 'SYN-AU1'), 'OF-AU', undefined, 'k-au1');
    expect(await contar(pool, 'SELECT count(*) AS count FROM inscripcion_auditoria WHERE institucion_id = $1', inst)).toBe(1);
    await expect(pool.query("UPDATE inscripcion_auditoria SET detalle = 'alterado' WHERE institucion_id = $1", [inst])).rejects.toThrow();
    await expect(pool.query('DELETE FROM inscripcion_auditoria WHERE institucion_id = $1', [inst])).rejects.toThrow();
    await expect(pool.query('TRUNCATE inscripcion_auditoria')).rejects.toThrow();
  });

  it('cupoOcupadoNoPuedeSuperarElTotalAunqueSeEscribaSQLDirecto', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OF-CK', 1, 1);
    await expect(pool.query("UPDATE inscripcion_oferta SET cupo_ocupado = 2 WHERE institucion_id = $1 AND oferta_id = 'OF-CK'", [inst])).rejects.toThrow();
    expect(await cupoOcupado(pool, inst, 'OF-CK')).toBe(1);
  });
});
