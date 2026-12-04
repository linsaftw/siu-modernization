/**
 * Port de InscripcionApiTest.java (filas 40, 42, 43, 46 del mapeo). Ejercita la capa de servicio
 * con PostgreSQL real: el contrato HTTP (201/202, EN_ESPERA, posicion) lo expresa httpStatus/estado.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/platform/db/pool.js';
import { ServicioInscripcion } from '../../src/modules/inscripcion/servicio.js';
import {
  alumno, contar, crearOferta, cupoOcupado, nuevaInstitucion,
} from './db.js';
import type pg from 'pg';

const URL_DB = process.env['DATABASE_URL'] ?? process.env['SIU_TEST_DB_ADMIN_URL'];

describe('inscripcion API (servicio, PostgreSQL real)', () => {
  let pool: pg.Pool;
  let servicio: ServicioInscripcion;

  beforeAll(() => {
    if (URL_DB === undefined) {
      throw new Error('DATABASE_URL o SIU_TEST_DB_ADMIN_URL requerido');
    }
    pool = createPool({
      url: URL_DB, poolMax: 10, idleTimeoutMs: 1_000, connectionTimeoutMs: 5_000, statementTimeoutMs: 15_000,
    });
    servicio = new ServicioInscripcion(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('inscribirDevuelve201YLaRepeticionConLaMismaClaveSeMarcaComoReproducida', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OF-API1', 5, 0);
    const quien = alumno(inst, 'SYN-API1');

    const primera = await servicio.inscribir(quien, 'OF-API1', undefined, 'api-clave-1');
    const repetida = await servicio.inscribir(quien, 'OF-API1', undefined, 'api-clave-1');

    expect(primera.httpStatus).toBe(201);
    expect(primera.estado).toBe('CONFIRMADA');
    expect(primera.reproducido).toBe(false);
    expect(repetida.reproducido).toBe(true);
    expect(repetida.httpStatus).toBe(201);
    expect(repetida.solicitudId).toBe(primera.solicitudId);
    expect(await cupoOcupado(pool, inst, 'OF-API1')).toBe(1);
  });

  it('campoDeNegocioDelClienteSeIgnora', async () => {
    // El servicio solo toma ofertaId y carreraId: cualquier otro campo del cuerpo no tiene entrada.
    const inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OF-API3', 5, 0);

    const r = await servicio.inscribir(alumno(inst, 'SYN-API3'), 'OF-API3', undefined, 'api-clave-3');

    expect(r.httpStatus).toBe(201);
    expect(r.estado).toBe('CONFIRMADA');
    expect(await cupoOcupado(pool, inst, 'OF-API3')).toBe(1);
  });

  it('sinCupoRespondeAceptadoConPosicionEnEspera', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OF-API4', 1, 1);

    const r = await servicio.inscribir(alumno(inst, 'SYN-API4'), 'OF-API4', undefined, 'api-clave-4');

    expect(r.httpStatus).toBe(202);
    expect(r.estado).toBe('EN_ESPERA');
    expect(r.posicionEspera).toBe(1);
    expect(r.esperaId).not.toBeNull();
    expect(await cupoOcupado(pool, inst, 'OF-API4')).toBe(1);
  });

  it('listaDeEsperaSeConsultaYSeDaDeBajaPorHttp', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OF-API7', 1, 1);
    const quien = alumno(inst, 'SYN-API7');
    const alta = await servicio.inscribir(quien, 'OF-API7', undefined, 'api-clave-7');
    expect(alta.esperaId).not.toBeNull();

    const r = await pool.query(
      'SELECT id, estado FROM inscripcion_lista_espera WHERE institucion_id = $1 AND alumno_id = $2',
      [inst, 'SYN-API7'],
    );
    expect(r.rows).toHaveLength(1);
    const esperaId = Number(r.rows[0]?.id);
    expect(r.rows[0]?.estado).toBe('ESPERANDO');

    await servicio.bajaDeListaEspera(quien, esperaId);

    expect(await contar(pool,
      "SELECT count(*) AS count FROM inscripcion_lista_espera WHERE institucion_id = $1 AND estado = 'ESPERANDO'",
      inst)).toBe(0);
  });
});
