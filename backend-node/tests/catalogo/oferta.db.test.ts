/**
 * Pruebas de integracion del slice oferta contra PostgreSQL 17 real (DATABASE_URL).
 * Sin DATABASE_URL la suite falla con error claro: la base es obligatoria. Las migraciones
 * Flyway (V100..V204) deben estar aplicadas en la base apuntada. No se usan mocks para cupos.
 * Mapeo: OfertaIntegrationTest.reservaYLiberaSinSobrepasarCupoNiBajarDeCero y concurrenciaNoSobrevendeCupos.
 */
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/platform/db/pool.js';
import { testConfig } from '../helpers/config.js';
import {
  crearComisionSobre,
  crearPeriodoSobre,
  liberarCupoSobre,
  obtenerComisionSobre,
  reservarCupoSobre,
} from '../../src/modules/catalogo/oferta.js';
import { CatalogoError } from '../../src/modules/catalogo/problema.js';

const url = process.env['DATABASE_URL'];
if (!url) {
  throw new Error('Falta DATABASE_URL: oferta contra PostgreSQL real requiere PostgreSQL 17 con migraciones V2xx.');
}

describe('oferta contra PostgreSQL real', () => {
  let pool: pg.Pool;

  beforeAll(() => {
    pool = createPool({ ...testConfig().database, url: url ?? "", poolMax: 20 });
  });

  afterAll(async () => {
    await pool.end();
  });

  function sufijo(): string {
    return String(Math.floor(100_000_000 + Math.random() * 899_999_999));
  }

  async function materiaC1(): Promise<number> {
    const s = sufijo();
    const carrera = await pool.query<{ id: number }>(
      "INSERT INTO catalogo_carrera (institucion_codigo, codigo, nombre, titulo_otorgado, duracion_anios, estado) VALUES ('DEMO', $1, 'Carrera oferta', 'Titulo', 2, 'ACTIVA') RETURNING id",
      ['O' + s],
    );
    const plan = await pool.query<{ id: number }>(
      "INSERT INTO catalogo_plan_estudios (carrera_id, codigo, descripcion, vigente_desde, estado, carga_horaria_total) VALUES ($1, $2, 'Plan oferta', '2027-01-01', 'VIGENTE', 100) RETURNING id",
      [carrera.rows[0]?.id, 'P' + s],
    );
    const materia = await pool.query<{ id: number }>(
      "INSERT INTO catalogo_materia (plan_id, codigo, nombre, anio, cuatrimestre, tipo, carga_horaria) VALUES ($1, $2, 'Materia', 1, 'C1', 'OBLIGATORIA', 64) RETURNING id",
      [plan.rows[0]?.id, 'M' + s],
    );
    return Number(materia.rows[0]?.id);
  }

  async function periodoC1(): Promise<number> {
    const dto = await crearPeriodoSobre(pool, {
      codigo: 'T' + sufijo(),
      anio: 2027,
      cuatrimestre: 'C1',
      inicioInscripcion: '2027-02-01',
      finInscripcion: '2027-02-20',
      inicioClases: '2027-03-01',
      finClases: '2027-06-30',
      finExamenes: '2027-07-31',
    });
    return dto.id;
  }

  const entradaComision = (codigo: string, cupo: number) => ({
    codigo,
    turno: 'MANANA' as const,
    sede: 'Sede Central Demo',
    dias: ['LU', 'MI'],
    horaInicio: '08:00:00',
    horaFin: '10:30:00',
    docenteSintetico: 'Docente sintetico 99',
    cupoTotal: cupo,
  });

  it('reserva y libera sin sobrepasar cupo ni bajar de cero', async () => {
    const materiaId = await materiaC1();
    const periodoId = await periodoC1();
    const comisionId = (await crearComisionSobre(pool, materiaId, periodoId, entradaComision('A', 2))).id;

    expect((await reservarCupoSobre(pool, comisionId)).cupoDisponible).toBe(1);
    expect((await reservarCupoSobre(pool, comisionId)).cupoDisponible).toBe(0);
    await expect(reservarCupoSobre(pool, comisionId)).rejects.toMatchObject({ statusCode: 409 });

    expect((await liberarCupoSobre(pool, comisionId)).cupoDisponible).toBe(1);
    expect((await liberarCupoSobre(pool, comisionId)).cupoDisponible).toBe(2);
    await expect(liberarCupoSobre(pool, comisionId)).rejects.toBeInstanceOf(CatalogoError);
    expect((await obtenerComisionSobre(pool, comisionId)).cupoOcupado).toBe(0);
  });

  it('60 peticiones concurrentes por cupo de 5 no sobrevenden', async () => {
    const materiaId = await materiaC1();
    const periodoId = await periodoC1();
    const comisionId = (await crearComisionSobre(pool, materiaId, periodoId, entradaComision('A', 5))).id;

    const resultados = await Promise.allSettled(
      Array.from({ length: 60 }, () => reservarCupoSobre(pool, comisionId)),
    );
    const ganadas = resultados.filter((r) => r.status === 'fulfilled').length;
    const rechazadas = resultados.filter(
      (r) => r.status === 'rejected' && r.reason instanceof CatalogoError && r.reason.statusCode === 409,
    ).length;
    expect(ganadas).toBe(5);
    expect(rechazadas).toBe(55);
    const final = await obtenerComisionSobre(pool, comisionId);
    expect(final.cupoOcupado).toBe(5);
    expect(final.cupoDisponible).toBe(0);
  });
});
