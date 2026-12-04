import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/platform/db/pool.js';
import { ServicioInscripcion } from '../../src/modules/inscripcion/servicio.js';
import { alumno, contar, crearOferta, nuevaInstitucion } from './db.js';
import type pg from 'pg';

const URL_DB = process.env['DATABASE_URL'] ?? process.env['SIU_TEST_DB_ADMIN_URL'];
const NUMERO = /^REC-\d{4}-\d{6}$/;
const PETICIONES = 40;

describe('numeracion de recibos (PostgreSQL real)', () => {
  let pool: pg.Pool;
  let servicio: ServicioInscripcion;
  beforeAll(() => {
    if (URL_DB === undefined) throw new Error('DATABASE_URL o SIU_TEST_DB_ADMIN_URL requerido');
    pool = createPool({ url: URL_DB, poolMax: 40, idleTimeoutMs: 1_000, connectionTimeoutMs: 5_000, statementTimeoutMs: 15_000 });
    servicio = new ServicioInscripcion(pool);
  });
  afterAll(async () => { await pool.end(); });

  it('recibosConcurrentesTienenNumerosUnicosSinHuecos', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OF-NUM', PETICIONES + 10, 0);
    const resultados = await Promise.all(Array.from({ length: PETICIONES }, (_, i) =>
      servicio.inscribir(alumno(inst, `SYN-N${String(i).padStart(3, '0')}`), 'OF-NUM', undefined, `k-num-${i}`)));
    const numeros = resultados.map((r) => r.numeroRecibo);
    expect(resultados.every((r) => r.estado === 'CONFIRMADA')).toBe(true);
    expect(numeros.every((n) => n !== null && NUMERO.test(n))).toBe(true);
    const secuencias = numeros.map((n) => Number(n!.slice(9))).sort((a, b) => a - b);
    expect(new Set(numeros).size).toBe(PETICIONES);
    expect(secuencias).toEqual(Array.from({ length: PETICIONES }, (_, i) => i + 1));
    expect(numeros[0]?.slice(4, 8)).toBe(String(new Date().getUTCFullYear()));
    expect(await contar(pool, "SELECT count(*) AS count FROM inscripcion_recibo WHERE institucion_id = $1 AND tipo = 'INSCRIPCION'", inst)).toBe(PETICIONES);
  });

  it('listaDeEsperaNoEmiteNumeroDeRecibo', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OF-ESP', 1, 1);
    const espera = await servicio.inscribir(alumno(inst, 'SYN-ESP'), 'OF-ESP', undefined, 'k-esp');
    expect(espera.estado).toBe('EN_ESPERA');
    expect(espera.numeroRecibo).toBeNull();
    expect(await contar(pool, 'SELECT count(*) AS count FROM inscripcion_recibo WHERE institucion_id = $1', inst)).toBe(0);
  });

  it('ofertaSeListaYSeInscribePorCarrera', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OF-TDS', 5, 0);
    await crearOferta(pool, inst, 'OF-ADM', 5, 0);
    await pool.query("UPDATE inscripcion_oferta SET carrera_id = 'ADM' WHERE institucion_id = $1 AND oferta_id = 'OF-ADM'", [inst]);
    const quien = alumno(inst, 'SYN-CAR');
    expect((await servicio.ofertas(quien, 'TDS', 0, 20)).map((o) => o.ofertaId)).toEqual(['OF-TDS']);
    expect((await servicio.ofertas(quien, 'ADM', 0, 20)).map((o) => o.ofertaId)).toEqual(['OF-ADM']);
    expect((await servicio.ofertas(quien, undefined, 0, 20)).map((o) => o.carreraId).sort()).toEqual(['ADM', 'TDS']);
    await expect(servicio.inscribir(quien, 'OF-ADM', 'TDS', 'k-car-1'))
      .rejects.toMatchObject({ codigo: 'oferta_de_otra_carrera' });
    const ok = await servicio.inscribir(quien, 'OF-ADM', 'ADM', 'k-car-2');
    expect(ok.estado).toBe('CONFIRMADA');
    expect(ok.numeroRecibo).toMatch(NUMERO);
  });
});
