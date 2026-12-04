import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  agregarCorrelatividadSobre, crearCarreraSobre, crearMateriaSobre, crearPlanSobre,
  listarMateriasSobre,
} from '../../src/modules/catalogo/curricula.js';
import { createPool } from '../../src/platform/db/pool.js';
import { testConfig } from '../helpers/config.js';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('Falta DATABASE_URL: curricula requiere PostgreSQL 17 y migraciones V2xx.');

describe('curricula contra PostgreSQL real', () => {
  let pool: pg.Pool;
  beforeAll(() => { pool = createPool({ ...testConfig().database, url, poolMax: 8 }); });
  afterAll(async () => { await pool.end(); });

  async function carrera(codigo: string) {
    return crearCarreraSobre(pool, 'DEMO', { codigo, nombre: 'Carrera de prueba', tituloOtorgado: 'Titulo', duracionAnios: 3 });
  }
  async function plan(carreraId: number, codigo: string, estado: 'VIGENTE' | 'BORRADOR' = 'VIGENTE') {
    return crearPlanSobre(pool, carreraId, { codigo, descripcion: 'Plan prueba', vigenteDesde: '2027-01-01', estado, cargaHorariaTotal: 500 });
  }
  async function materia(planId: number, codigo: string, cuatrimestre: 'C1' | 'C2' = 'C1') {
    return crearMateriaSobre(pool, planId, { codigo, nombre: `Materia ${codigo}`, anio: 1, cuatrimestre, tipo: 'OBLIGATORIA', cargaHoraria: 96 });
  }
  const id = () => `C${Math.floor(100_000_000 + Math.random() * 899_999_999)}`;

  it('crea carrera, plan, materias; conflicto de codigo y listado sin duplicados', async () => {
    const codigo = id();
    const c = await carrera(codigo);
    const p = await plan(c.id, id());
    const m = await materia(p.id, 'M1');
    await expect(carrera(codigo)).rejects.toMatchObject({ statusCode: 409 });
    expect((await listarMateriasSobre(pool, p.id)).map((item) => item.codigo)).toEqual([m.codigo]);
  });

  it('rechaza ciclo de correlatividades', async () => {
    const c = await carrera(id());
    const p = await plan(c.id, id());
    const a = await materia(p.id, 'A');
    const b = await materia(p.id, 'B', 'C2');
    const d = await materia(p.id, 'C', 'C2');
    await agregarCorrelatividadSobre(pool, p.id, { materiaId: b.id, requiereMateriaId: a.id, tipo: 'REGULAR' });
    await agregarCorrelatividadSobre(pool, p.id, { materiaId: d.id, requiereMateriaId: b.id, tipo: 'APROBADA' });
    await expect(agregarCorrelatividadSobre(pool, p.id, { materiaId: a.id, requiereMateriaId: d.id, tipo: 'REGULAR' })).rejects.toMatchObject({ statusCode: 422 });
  });

  it('rechaza autorreferencia y correlativa de otro plan', async () => {
    const c = await carrera(id());
    const p = await plan(c.id, id());
    const m1 = await materia(p.id, 'X1');
    const m2 = await materia(p.id, 'X2');
    await expect(agregarCorrelatividadSobre(pool, p.id, { materiaId: m1.id, requiereMateriaId: m1.id, tipo: 'REGULAR' })).rejects.toMatchObject({ statusCode: 400 });
    const otro = await plan(c.id, id(), 'BORRADOR');
    const extranjera = await materia(otro.id, 'X3');
    await expect(agregarCorrelatividadSobre(pool, p.id, { materiaId: m2.id, requiereMateriaId: extranjera.id, tipo: 'APROBADA' })).rejects.toMatchObject({ statusCode: 422 });
  });
});
