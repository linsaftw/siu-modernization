/** Fuente sintetica determinista de A01 (port de AraucanoFuenteSintetica.generar). Datos 100% sinteticos. */
import { describe, expect, it } from 'vitest';
import { validarPeriodo } from '../../src/modules/araucano/dominio.js';
import { ALUMNOS, generarFuente } from '../../src/modules/araucano/fuenteSintetica.js';
const periodo = validarPeriodo(2027);
describe('fuente sintetica', () => {
    it('es determinista: mismo periodo produce las mismas filas en el mismo orden', () => {
        expect(generarFuente(periodo)).toEqual(generarFuente(periodo));
    });
    it('genera exactamente un registro de archivo 0 por alumno', () => {
        const alumnos = generarFuente(periodo).filter((r) => r.archivo === 0);
        expect(alumnos).toHaveLength(ALUMNOS);
        expect(new Set(alumnos.map((r) => r.alumnoId)).size).toBe(ALUMNOS);
    });
    it('el 10 por ciento de los alumnos no tiene oferta (archivo 1)', () => {
        const conOferta = new Set(generarFuente(periodo).filter((r) => r.archivo === 1).map((r) => r.alumnoId));
        const sinOferta = [...Array(ALUMNOS).keys()]
            .map((i) => `ALU-${String(i + 1).padStart(6, '0')}`)
            .filter((id) => !conOferta.has(id));
        expect(sinOferta).toEqual(['ALU-000010', 'ALU-000020', 'ALU-000030', 'ALU-000040']);
    });
    it('no repite la clave (archivo, alumno, seq)', () => {
        const claves = generarFuente(periodo).map((r) => `${r.archivo}|${r.alumnoId}|${r.seq}`);
        expect(new Set(claves).size).toBe(claves.length);
    });
    it('las fechas de actividades caen dentro de la ventana del periodo', () => {
        for (const r of generarFuente(periodo)) {
            if (r.fecha !== null) {
                expect(r.fecha >= periodo.desde && r.fecha <= periodo.hasta).toBe(true);
            }
        }
    });
    it('solo usa alumnos ALU-NNNNNN y los codigos del catalogo sintetico', () => {
        for (const r of generarFuente(periodo)) {
            expect(r.alumnoId).toMatch(/^ALU-\d{6}$/);
            if (r.archivo === 1) {
                expect(['TSLIC01', 'TSTEC01', 'TSPOS01']).toContain(r.codigoTitulo);
            }
        }
    });
});
//# sourceMappingURL=fuenteSintetica.test.js.map