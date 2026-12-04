import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

describe('AccesoIntegracionTest auditoria (PostgreSQL real)', () => {
  let pool: pg.Pool;
  let db: DbAislada;
  beforeAll(async () => { db = await prepararDbAislada(); pool = new pg.Pool({ connectionString: db.url }); });
  afterAll(async () => { await pool.end(); await db.cerrar(); });
  it('auditoria es de solo insercion', async () => {
    const { rows } = await pool.query<{ id: string }>(
      "INSERT INTO acc_auditoria (institucion_id, evento, resultado) VALUES (NULL, 'PRUEBA_INMUTABILIDAD', 'OK') RETURNING id",
    );
    const id = rows[0]!.id;
    await expect(pool.query("UPDATE acc_auditoria SET resultado = 'ALTERADO' WHERE id = $1", [id]))
      .rejects.toThrow();
    await expect(pool.query('DELETE FROM acc_auditoria WHERE id = $1', [id])).rejects.toThrow();
  });
});
