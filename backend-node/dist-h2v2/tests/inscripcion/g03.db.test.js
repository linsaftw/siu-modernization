/**
 * Gate G03: 100 reservas concurrentes sobre un cupo N<100 contra PostgreSQL real.
 * Oraculo: InscripcionConcurrenciaIntegracionTest (Java). Verifica cero sobreventa y que las
 * claves idempotentes repetidas devuelven el mismo recibo. Datos sinteticos.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAY_DB, abrirEntorno, alumno, contar, crearOferta, cupoOcupado, nuevaInstitucion, } from './db.js';
const PETICIONES = 100;
const CUPO_N = 30;
/** Lanza n tareas que arrancan a la vez y devuelve sus resultados en orden de envio. */
async function concurrente(n, tarea) {
    let liberar = () => undefined;
    const arranque = new Promise((resolve) => {
        liberar = resolve;
    });
    const tareas = Array.from({ length: n }, (_, i) => arranque.then(() => tarea(i)));
    liberar();
    return Promise.all(tareas);
}
describe.skipIf(!HAY_DB)('G03 reservas concurrentes sobre cupo N<100 (PostgreSQL real)', () => {
    let env;
    beforeAll(() => {
        env = abrirEntorno(40);
    });
    afterAll(async () => {
        await env.cerrar();
    });
    it('cienAlumnosDistintosSobreCupoNNuncaSobrevenden', async () => {
        const inst = nuevaInstitucion();
        await crearOferta(env.pool, inst, 'OF-G03', CUPO_N, 0);
        const resultados = await concurrente(PETICIONES, (i) => {
            const id = `SYN-G${String(i).padStart(3, '0')}`;
            return env.servicio.inscribir(alumno(inst, id), 'OF-G03', undefined, `g03-${id}`);
        });
        const confirmadas = resultados.filter((r) => r.estado === 'CONFIRMADA');
        const enEspera = resultados.filter((r) => r.estado === 'EN_ESPERA');
        expect(confirmadas.length).toBe(CUPO_N);
        expect(enEspera.length).toBe(PETICIONES - CUPO_N);
        expect(await cupoOcupado(env.pool, inst, 'OF-G03')).toBe(CUPO_N);
        expect(await contar(env.pool, "SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1 AND estado = 'CONFIRMADA'", inst)).toBe(CUPO_N);
        // Sin sobreventa: ningun alumno aparece dos veces en solicitudes activas.
        expect(await contar(env.pool, `SELECT count(*) AS count FROM (
      SELECT alumno_id FROM inscripcion_solicitud
      WHERE institucion_id = $1 AND estado = 'CONFIRMADA'
      GROUP BY alumno_id HAVING count(*) > 1) d`, inst)).toBe(0);
        // Lista de espera: posiciones 1..70 sin huecos ni repetidos.
        const posiciones = enEspera.map((r) => r.posicionEspera).filter((p) => p !== null)
            .sort((a, b) => a - b);
        expect(posiciones).toEqual(Array.from({ length: PETICIONES - CUPO_N }, (_, i) => i + 1));
    });
    it('clavesIdempotentesRepetidasDevuelvenElMismoRecibo', async () => {
        const inst = nuevaInstitucion();
        const ALUMNOS = 20;
        const REPETICIONES = 5; // 20 x 5 = 100 peticiones concurrentes
        await crearOferta(env.pool, inst, 'OF-IDEM', CUPO_N, 0);
        const resultados = await concurrente(ALUMNOS * REPETICIONES, (i) => {
            const id = `SYN-I${String(i % ALUMNOS).padStart(3, '0')}`;
            return env.servicio.inscribir(alumno(inst, id), 'OF-IDEM', undefined, `idem-${id}`);
        });
        const porAlumno = new Map();
        resultados.forEach((r, i) => {
            const clave = i % ALUMNOS;
            porAlumno.set(clave, [...(porAlumno.get(clave) ?? []), r]);
        });
        for (const [, grupo] of porAlumno) {
            expect(grupo.length).toBe(REPETICIONES);
            const primero = grupo[0];
            expect(primero.estado).toBe('CONFIRMADA');
            for (const r of grupo) {
                expect(r.solicitudId).toBe(primero.solicitudId);
                expect(r.numeroRecibo).toBe(primero.numeroRecibo);
                expect(r.estado).toBe('CONFIRMADA');
            }
            expect(grupo.filter((r) => !r.reproducido).length).toBe(1);
        }
        expect(await contar(env.pool, 'SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1', inst)).toBe(ALUMNOS);
        expect(await cupoOcupado(env.pool, inst, 'OF-IDEM')).toBe(ALUMNOS);
    });
});
//# sourceMappingURL=g03.db.test.js.map