/**
 * Semilla idempotente del catalogo demo con titular docente (port minimo de CatalogoSeeder.java,
 * solo la parte que usa V204 docente_usuario). Datos 100% sinteticos.
 *
 * Crea, si no existen, un periodo, una carrera, un plan, una materia y dos comisiones:
 * - comision "A": titular docente.a (catalogo_comision.docente_usuario, V204).
 * - comision "B": sin titular (sirve para probar que un docente no ve comisiones ajenas).
 *
 * Idempotente: si ya hay una comision con docente_usuario = docente.a, no hace nada.
 * Requiere que acc_usuario ya tenga la cuenta docente.a (acceso/semilla.ts sembrarAccesoDemo).
 */
import { withTransaction, type ConnectablePool, type TxClient } from '../../platform/db/pool.js';

export const DOCENTE_TITULAR_DEMO = 'docente.a';
export const INSTITUCION_CODIGO_CATALOGO_DEMO = 'DEMO-UNIV';

const SQL_EXISTE_TITULAR = `
SELECT count(*)::int AS total FROM catalogo_comision WHERE docente_usuario = $1`;

const SQL_PERIODO = `
INSERT INTO catalogo_periodo_lectivo
    (codigo, anio, cuatrimestre, inicio_inscripcion, fin_inscripcion, inicio_clases, fin_clases, fin_examenes)
VALUES ('2027-1', 2027, 'C1', '2027-02-01', '2027-02-28', '2027-03-01', '2027-06-30', '2027-07-15')
ON CONFLICT (codigo) DO NOTHING`;

const SQL_CARRERA = `
INSERT INTO catalogo_carrera (institucion_codigo, codigo, nombre, titulo_otorgado, duracion_anios, estado, origen)
VALUES ($1, 'CS-DEMO', 'Carrera sintetica demo', 'Tecnico sintetico', 3, 'ACTIVA', 'SEED-DEMO')
ON CONFLICT (institucion_codigo, codigo) DO NOTHING`;

const SQL_PLAN = `
INSERT INTO catalogo_plan_estudios (carrera_id, codigo, descripcion, vigente_desde, estado, carga_horaria_total)
SELECT id, 'PLAN-2027', 'Plan sintetico 2027', '2027-01-01', 'VIGENTE', 64
FROM catalogo_carrera WHERE institucion_codigo = $1 AND codigo = 'CS-DEMO'
ON CONFLICT (carrera_id, codigo) DO NOTHING`;

const SQL_MATERIA = `
INSERT INTO catalogo_materia (plan_id, codigo, nombre, anio, cuatrimestre, tipo, carga_horaria)
SELECT p.id, 'MAT-01', 'Materia sintetica 01', 1, 'C1', 'OBLIGATORIA', 64
FROM catalogo_plan_estudios p
JOIN catalogo_carrera c ON c.id = p.carrera_id
WHERE c.institucion_codigo = $1 AND c.codigo = 'CS-DEMO' AND p.codigo = 'PLAN-2027'
ON CONFLICT (plan_id, codigo) DO NOTHING`;

const SQL_COMISION = `
INSERT INTO catalogo_comision
    (materia_id, periodo_id, codigo, turno, sede, dias, hora_inicio, hora_fin,
     docente_sintetico, cupo_total, cupo_ocupado, estado, docente_usuario)
SELECT m.id, p.id, $2::varchar, 'MANANA', 'Sede Central Demo', 'LU,MI', '08:00', '10:00',
       'Docente sintetico 01', 40, 0, 'ABIERTA', $3::varchar
FROM catalogo_materia m
JOIN catalogo_plan_estudios pl ON pl.id = m.plan_id
JOIN catalogo_carrera c ON c.id = pl.carrera_id
JOIN catalogo_periodo_lectivo p ON p.codigo = '2027-1'
WHERE c.institucion_codigo = $1 AND c.codigo = 'CS-DEMO' AND m.codigo = 'MAT-01'
ON CONFLICT (materia_id, periodo_id, codigo) DO NOTHING`;

async function ejecutar(tx: TxClient, sql: string, valores: readonly unknown[]): Promise<void> {
  await tx.query(sql, valores);
}

/** Siembra idempotente del catalogo demo con titular docente.a. Una sola transaccion. */
export async function sembrarCatalogoDocenteDemo(pool: ConnectablePool): Promise<void> {
  await withTransaction(pool, async (tx) => {
    const existentes = (await tx.query(SQL_EXISTE_TITULAR, [DOCENTE_TITULAR_DEMO])) as { rows: { total: number }[] };
    if ((existentes.rows[0]?.total ?? 0) > 0) {
      return;
    }
    const inst = INSTITUCION_CODIGO_CATALOGO_DEMO;
    await ejecutar(tx, SQL_PERIODO, []);
    await ejecutar(tx, SQL_CARRERA, [inst]);
    await ejecutar(tx, SQL_PLAN, [inst]);
    await ejecutar(tx, SQL_MATERIA, [inst]);
    await ejecutar(tx, SQL_COMISION, [inst, 'A', DOCENTE_TITULAR_DEMO]);
    await ejecutar(tx, SQL_COMISION, [inst, 'B', null]);
  });
}
