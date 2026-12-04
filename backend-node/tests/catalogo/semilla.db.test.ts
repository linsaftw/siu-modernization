import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/platform/db/pool.js';
import { sembrarCatalogoDocenteDemo } from '../../src/modules/catalogo/semilla.js';
import { listarCarrerasSobre, listarPlanesSobre, listarMateriasSobre, evaluarCursadaSobre } from '../../src/modules/catalogo/curricula.js';

const url = process.env['DATABASE_URL'] ?? process.env['SIU_TEST_DB_ADMIN_URL'];
describe('semilla catalogo PostgreSQL real', () => {
  let pool: ReturnType<typeof createPool>;
  beforeAll(() => {
    if (!url) throw new Error('DATABASE_URL o SIU_TEST_DB_ADMIN_URL requerido');
    pool = createPool({ url, poolMax: 8, idleTimeoutMs: 1000, connectionTimeoutMs: 5000, statementTimeoutMs: 15000 });
  });
  afterAll(async () => { await pool.end(); });
  it('cargaRecuentosEsperadosEIdempotente', async () => {
    await sembrarCatalogoDocenteDemo(pool);
    const carreras = await listarCarrerasSobre(pool, 'DEMO-UNIV');
    expect(carreras.map((c) => c.codigo)).toContain('CS-DEMO');
    const carrera = carreras.find((c) => c.codigo === 'CS-DEMO');
    if (!carrera) throw new Error('Falta carrera semilla');
    const planes = await listarPlanesSobre(pool, carrera.id);
    const plan = planes.find((p) => p.codigo === 'PLAN-2027');
    if (!plan) throw new Error('Falta plan semilla');
    expect(await listarMateriasSobre(pool, plan.id)).toHaveLength(1);
    const antes = await pool.query("SELECT count(*)::int AS n FROM catalogo_comision c JOIN catalogo_materia m ON m.id=c.materia_id JOIN catalogo_plan_estudios p ON p.id=m.plan_id WHERE p.carrera_id=$1", [carrera.id]);
    await sembrarCatalogoDocenteDemo(pool);
    const despues = await pool.query("SELECT count(*)::int AS n FROM catalogo_comision c JOIN catalogo_materia m ON m.id=c.materia_id JOIN catalogo_plan_estudios p ON p.id=m.plan_id WHERE p.carrera_id=$1", [carrera.id]);
    expect(Number(despues.rows[0]?.n)).toBe(Number(antes.rows[0]?.n));
  });
  it('correlativasDelFixtureSeEvaluanComoEnLaRegla', async () => {
    await sembrarCatalogoDocenteDemo(pool);
    const carreras = await listarCarrerasSobre(pool, 'DEMO-UNIV');
    const carrera = carreras.find((c) => c.codigo === 'CS-DEMO');
    if (!carrera) throw new Error('Falta carrera semilla');
    const plan = (await listarPlanesSobre(pool, carrera.id)).find((p) => p.codigo === 'PLAN-2027');
    if (!plan) throw new Error('Falta plan semilla');
    const materias = await listarMateriasSobre(pool, plan.id);
    const resultado = await evaluarCursadaSobre(pool, plan.id, { materiaId: materias[0]!.id, regulares: [], aprobadas: [] });
    expect(resultado.puedeCursar).toBe(true);
  });
});
