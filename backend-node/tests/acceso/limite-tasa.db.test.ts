/**
 * Port parcial de AccesoLimiteTasaTest.java. Requiere DATABASE_URL (PostgreSQL 17 con la migracion
 * de acc_limite_tasa). Solo se porta limitadorCuentaVentanaFijaYRechazaTrasElMaximo: las dos pruebas HTTP
 * (login y recuperacion por usuario) dependen de ServicioAcceso y del cliente de prueba, pendientes.
 */
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LimitadorTasa } from '../../src/modules/acceso/limitador-tasa.js';

const URL_BD = process.env['DATABASE_URL'];

if (URL_BD === undefined || URL_BD === '') {
  throw new Error('Falta DATABASE_URL: AccesoLimiteTasaTest requiere PostgreSQL 17 real.');
}

describe('AccesoLimiteTasaTest (limitador, PostgreSQL real)', () => {
  let pool: pg.Pool;
  let limitador: LimitadorTasa;

  beforeAll(() => {
    pool = new pg.Pool({ connectionString: URL_BD });
    limitador = new LimitadorTasa(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('limitadorCuentaVentanaFijaYRechazaTrasElMaximo', async () => {
    const clave = `prueba.${randomUUID()}`;
    const cinco = 5 * 60_000;
    expect(await limitador.permitir('prueba', clave, 2, cinco)).toBe(true);
    expect(await limitador.permitir('prueba', clave, 2, cinco)).toBe(true);
    expect(await limitador.permitir('prueba', clave, 2, cinco)).toBe(false);
  });
});
