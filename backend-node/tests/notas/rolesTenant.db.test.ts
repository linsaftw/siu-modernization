/**
 * Port de RolesYTenantLoginRealIntegracionTest.java (metodos de notas) sobre PostgreSQL real.
 * Un docente sin asignacion recibe 403 sin datos del acta ajena; un alumno no puede leer actas.
 * Requiere SIU_TEST_DB_ADMIN_URL: la base aislada del run es obligatoria, no se simula.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';
import { sembrarDemoParaPruebas } from '../soporte/semillaDemo.js';
import { abrirEntornoNotas, peticion, sesion, type EntornoNotas } from './db.js';

const BASE = '/api/demo/v1/notas';
const DOCENTE = 'docente.a';

describe('notas: roles y tenant con login real (PostgreSQL real)', () => {
  let base: DbAislada | undefined;
  let entorno: EntornoNotas;
  let institucion: number;
  let comisionDelDocente: string;
  let comisionAjena: string;

  beforeAll(async () => {
    base = await prepararDbAislada();
    entorno = abrirEntornoNotas();
    await sembrarDemoParaPruebas(entorno.pool);

    const inst = await entorno.pool.query<{ id: string }>(
      'SELECT institucion_id::text AS id FROM acc_usuario WHERE usuario = $1', [DOCENTE]);
    institucion = Number(inst.rows[0]?.id);
    if (!Number.isFinite(institucion)) throw new Error('El seed debe asignar institucion a docente.a');

    const propias = await entorno.pool.query<{ id: string }>(
      'SELECT id::text AS id FROM catalogo_comision WHERE docente_usuario = $1 ORDER BY id LIMIT 1', [DOCENTE]);
    comisionDelDocente = propias.rows[0]?.id ?? '';
    if (comisionDelDocente === '') throw new Error('El seed debe asignar comisiones a docente.a');

    const ajenas = await entorno.pool.query<{ id: string }>(
      'SELECT id::text AS id FROM catalogo_comision WHERE docente_usuario IS DISTINCT FROM $1 ORDER BY id LIMIT 1',
      [DOCENTE]);
    comisionAjena = ajenas.rows[0]?.id ?? '';
    if (comisionAjena === '') throw new Error('El seed debe tener comisiones de otro docente');
  });

  afterAll(async () => {
    await entorno.cerrar();
    await base?.cerrar();
  });

  it('notasDocenteSinAsignacionRecibeProhibidoSinDatos', async () => {
    const r = await peticion(entorno, 'GET', `${BASE}/comisiones/${comisionAjena}/acta`,
      sesion(DOCENTE, institucion, 'DOCENTE'));
    expect(r.status).toBe(403);
    expect(r.body).toContain('COMISION_NO_ASIGNADA');
    expect(r.json).toMatchObject({ codigo: 'COMISION_NO_ASIGNADA' });
  });

  it('notasRolAlumnoRecibeProhibido', async () => {
    const r = await peticion(entorno, 'GET', `${BASE}/comisiones/${comisionDelDocente}/acta`,
      sesion('alumno.a', institucion, 'ALUMNO'));
    expect(r.status).toBe(403);
  });
});
