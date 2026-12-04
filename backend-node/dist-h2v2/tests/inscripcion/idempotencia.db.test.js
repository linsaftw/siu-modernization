/** Port de InscripcionIdempotenciaTest.java (G02, T-11). Requiere DATABASE_URL. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InscripcionError } from '../../src/modules/inscripcion/errores.js';
import { HAY_DB, abrirEntorno, alumno, contar, crearOferta, cupoOcupado, nuevaInstitucion, } from './db.js';
describe.skipIf(!HAY_DB)('inscripcion idempotencia (PostgreSQL real)', () => {
    let env;
    beforeAll(() => {
        env = abrirEntorno(10);
    });
    afterAll(async () => {
        await env.cerrar();
    });
    it('mismaClaveYMismoCuerpoDevuelveElMismoResultadoSinDuplicar', async () => {
        const inst = nuevaInstitucion();
        await crearOferta(env.pool, inst, 'OF-I1', 5, 0);
        const primero = await env.servicio.inscribir(alumno(inst, 'SYN-I1'), 'OF-I1', undefined, 'clave-001');
        const repetido = await env.servicio.inscribir(alumno(inst, 'SYN-I1'), 'OF-I1', undefined, 'clave-001');
        expect(primero.reproducido).toBe(false);
        expect(repetido.reproducido).toBe(true);
        expect(repetido.httpStatus).toBe(primero.httpStatus);
        expect(repetido.solicitudId).toBe(primero.solicitudId);
        expect(await cupoOcupado(env.pool, inst, 'OF-I1')).toBe(1);
        expect(await contar(env.pool, 'SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1', inst)).toBe(1);
    });
    it('mismaClaveConOtroCuerpoRespondeCon422SinEscribir', async () => {
        const inst = nuevaInstitucion();
        await crearOferta(env.pool, inst, 'OF-I2', 5, 0);
        await crearOferta(env.pool, inst, 'OF-I3', 5, 0);
        await env.servicio.inscribir(alumno(inst, 'SYN-I2'), 'OF-I2', undefined, 'clave-002');
        const error = await env.servicio.inscribir(alumno(inst, 'SYN-I2'), 'OF-I3', undefined, 'clave-002')
            .catch((e) => e);
        expect(error).toBeInstanceOf(InscripcionError);
        expect(error.estado).toBe(422);
        expect(error.codigo).toBe('clave_con_otro_cuerpo');
        expect(await cupoOcupado(env.pool, inst, 'OF-I3')).toBe(0);
        expect(await contar(env.pool, 'SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1', inst)).toBe(1);
    });
    it('laMismaClaveEnOtroAlumnoEsUnaPeticionIndependiente', async () => {
        const inst = nuevaInstitucion();
        await crearOferta(env.pool, inst, 'OF-I4', 5, 0);
        const a = await env.servicio.inscribir(alumno(inst, 'SYN-IA'), 'OF-I4', undefined, 'clave-compartida');
        const b = await env.servicio.inscribir(alumno(inst, 'SYN-IB'), 'OF-I4', undefined, 'clave-compartida');
        expect(a.solicitudId).not.toBe(b.solicitudId);
        expect(a.reproducido).toBe(false);
        expect(b.reproducido).toBe(false);
        expect(await cupoOcupado(env.pool, inst, 'OF-I4')).toBe(2);
    });
    it('unaInscripcionActivaNoSeDuplicaConOtraClave', async () => {
        const inst = nuevaInstitucion();
        await crearOferta(env.pool, inst, 'OF-I5', 5, 0);
        await env.servicio.inscribir(alumno(inst, 'SYN-I5'), 'OF-I5', undefined, 'clave-A');
        const error = await env.servicio.inscribir(alumno(inst, 'SYN-I5'), 'OF-I5', undefined, 'clave-B')
            .catch((e) => e);
        expect(error.codigo).toBe('ya_inscripto');
        expect(await cupoOcupado(env.pool, inst, 'OF-I5')).toBe(1);
    });
    it('unaOfertaDeOtraInstitucionNoSeAlcanza', async () => {
        const instA = nuevaInstitucion();
        const instB = nuevaInstitucion();
        await crearOferta(env.pool, instA, 'OF-T', 5, 0);
        const error = await env.servicio.inscribir(alumno(instB, 'SYN-T1'), 'OF-T', undefined, 'clave-T')
            .catch((e) => e);
        expect(error.codigo).toBe('oferta_no_encontrada');
        expect(await cupoOcupado(env.pool, instA, 'OF-T')).toBe(0);
    });
});
//# sourceMappingURL=idempotencia.db.test.js.map