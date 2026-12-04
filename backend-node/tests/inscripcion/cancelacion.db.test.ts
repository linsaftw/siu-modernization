/**
 * Cancelacion, reactivacion, lista de espera y recibos de inscripcion contra PostgreSQL real.
 * Oraculo: InscripcionCancelacionTest (Java). Datos sinteticos.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  abrirEntorno, alumno, contar, crearOferta, cupoOcupado, nuevaInstitucion, type Entorno,
} from './db.js';

describe('Cancelacion y reactivacion de inscripcion (PostgreSQL real)', () => {
  let env: Entorno;

  beforeAll(() => {
    env = abrirEntorno(10);
  });

  afterAll(async () => {
    await env.cerrar();
  });

  it('cancelarLibraElCupoYPromueveAlPrimeroDeLaEspera', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-CAN1', 1, 0);
    const a = alumno(inst, 'SYN-A');
    const b = alumno(inst, 'SYN-B');

    const rA = await env.servicio.inscribir(a, 'OF-CAN1', undefined, 'can1-a');
    expect(rA.estado).toBe('CONFIRMADA');
    const rB = await env.servicio.inscribir(b, 'OF-CAN1', undefined, 'can1-b');
    expect(rB.estado).toBe('EN_ESPERA');

    await env.servicio.cancelar(a, rA.solicitudId ?? '');

    expect(await cupoOcupado(env.pool, inst, 'OF-CAN1')).toBe(1);
    expect(await contar(env.pool,
      "SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1 AND alumno_id = 'SYN-B' AND estado = 'CONFIRMADA'",
      inst)).toBe(1);
    expect(await contar(env.pool,
      "SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1 AND alumno_id = 'SYN-A' AND estado = 'CANCELADA'",
      inst)).toBe(1);
  });

  it('cancelarYReactivarVuelveAOcuparElCupoSiHayLugar', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-CAN2', 2, 0);
    const a = alumno(inst, 'SYN-A');

    const rA = await env.servicio.inscribir(a, 'OF-CAN2', undefined, 'can2-a');
    expect(rA.estado).toBe('CONFIRMADA');
    const cancelada = await env.servicio.cancelar(a, rA.solicitudId ?? '');
    expect(cancelada.estado).toBe('CANCELADA');
    expect(await cupoOcupado(env.pool, inst, 'OF-CAN2')).toBe(0);

    const reactivada = await env.servicio.reactivar(a, rA.solicitudId ?? '');
    expect(reactivada.estado).toBe('CONFIRMADA');
    expect(await cupoOcupado(env.pool, inst, 'OF-CAN2')).toBe(1);
  });

  it('reactivarSinCupoRespondeCupoAgotadoYNoCambiaNada', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-CAN3', 1, 0);
    const a = alumno(inst, 'SYN-A');
    const b = alumno(inst, 'SYN-B');

    const rA = await env.servicio.inscribir(a, 'OF-CAN3', undefined, 'can3-a');
    await env.servicio.cancelar(a, rA.solicitudId ?? '');
    const rB = await env.servicio.inscribir(b, 'OF-CAN3', undefined, 'can3-b');
    expect(rB.estado).toBe('CONFIRMADA');

    await expect(env.servicio.reactivar(a, rA.solicitudId ?? '')).rejects.toThrow();
    expect(await cupoOcupado(env.pool, inst, 'OF-CAN3')).toBe(1);
    expect(await contar(env.pool,
      "SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1 AND alumno_id = 'SYN-A' AND estado = 'CANCELADA'",
      inst)).toBe(1);
  });

  it('noSePuedeCancelarLaSolicitudDeOtroAlumno', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-CAN4', 2, 0);
    const a = alumno(inst, 'SYN-A');
    const b = alumno(inst, 'SYN-B');

    const rA = await env.servicio.inscribir(a, 'OF-CAN4', undefined, 'can4-a');
    await expect(env.servicio.cancelar(b, rA.solicitudId ?? '')).rejects.toThrow();
    expect(await contar(env.pool,
      "SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1 AND alumno_id = 'SYN-A' AND estado = 'CONFIRMADA'",
      inst)).toBe(1);
    expect(await cupoOcupado(env.pool, inst, 'OF-CAN4')).toBe(1);
  });

  it('bajaDeListaDeEsperaLiberaElTurno', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-CAN5', 1, 0);
    const a = alumno(inst, 'SYN-A');
    const b = alumno(inst, 'SYN-B');
    const c = alumno(inst, 'SYN-C');

    const rA = await env.servicio.inscribir(a, 'OF-CAN5', undefined, 'can5-a');
    const rB = await env.servicio.inscribir(b, 'OF-CAN5', undefined, 'can5-b');
    await env.servicio.inscribir(c, 'OF-CAN5', undefined, 'can5-c');
    expect(rB.estado).toBe('EN_ESPERA');

    await env.servicio.bajaDeListaEspera(b, rB.esperaId ?? -1);
    await env.servicio.cancelar(a, rA.solicitudId ?? '');

    expect(await contar(env.pool,
      "SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1 AND alumno_id = 'SYN-C' AND estado = 'CONFIRMADA'",
      inst)).toBe(1);
    expect(await contar(env.pool,
      "SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1 AND alumno_id = 'SYN-B' AND estado = 'CONFIRMADA'",
      inst)).toBe(0);
    expect(await cupoOcupado(env.pool, inst, 'OF-CAN5')).toBe(1);
  });

  it('requisitoNoCumplidoRechazaSinEscribirNada', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-CAN8', 2, 0);
    await env.pool.query(
      'INSERT INTO inscripcion_requisito (institucion_id, oferta_id, materia_requerida) VALUES ($1, $2, $3)',
      [inst, 'OF-CAN8', 'SYN-MAT1'],
    );
    const a = alumno(inst, 'SYN-RQ');

    await expect(env.servicio.inscribir(a, 'OF-CAN8', undefined, 'can8-rq'))
      .rejects.toMatchObject({ codigo: 'requisitos_no_cumplidos' });
    expect(await cupoOcupado(env.pool, inst, 'OF-CAN8')).toBe(0);
    expect(await contar(env.pool,
      'SELECT count(*) AS count FROM inscripcion_idempotencia WHERE institucion_id = $1',
      inst)).toBe(0);
  });

  it('requisitoCumplidoPermiteInscribir', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-CAN9', 2, 0);
    await env.pool.query(
      'INSERT INTO inscripcion_requisito (institucion_id, oferta_id, materia_requerida) VALUES ($1, $2, $3)',
      [inst, 'OF-CAN9', 'SYN-MAT2'],
    );
    await env.pool.query(
      'INSERT INTO inscripcion_materia_aprobada (institucion_id, alumno_id, materia_codigo) VALUES ($1, $2, $3)',
      [inst, 'SYN-RQ2', 'SYN-MAT2'],
    );

    const resultado = await env.servicio.inscribir(alumno(inst, 'SYN-RQ2'), 'OF-CAN9', undefined, 'can9-rq2');

    expect(resultado.estado).toBe('CONFIRMADA');
  });

  it('recibosDeInscripcionYAnulacionSonVerificables', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-CAN6', 1, 0);
    const a = alumno(inst, 'SYN-A');

    const rA = await env.servicio.inscribir(a, 'OF-CAN6', undefined, 'can6-a');
    const solicitudId = rA.solicitudId ?? '';
    await env.servicio.cancelar(a, solicitudId);

    const recibos = await env.servicio.recibos(a, solicitudId);
    expect(recibos.map((r) => r.tipo)).toEqual(['INSCRIPCION', 'ANULACION']);
    for (const r of recibos) {
      expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(r.numeroRecibo).toMatch(/\S/);
    }
  });
});
