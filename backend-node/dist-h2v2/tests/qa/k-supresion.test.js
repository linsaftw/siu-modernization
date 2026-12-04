import { describe, expect, it } from 'vitest';
import { K_SUPRESION, suprimirCeldas } from '../../src/modules/planning/informes/supresion.js';
import { exportarCsv } from '../../src/modules/planning/csv/exportarCsv.js';
// QA independiente (slot 47): k<5 con supresion complementaria, tambien en export y filtros.
const celdas = (ns) => ns.map((n, i) => ({ etiqueta: `g${i}`, n }));
describe('QA B/C/D: supresion k<5', () => {
    it('umbral fijo K_SUPRESION = 5', () => {
        expect(K_SUPRESION).toBe(5);
    });
    it('n=4 es primaria y n=5 se publica (frontera exacta)', () => {
        const r = suprimirCeldas(celdas([4, 5, 9]));
        expect(r[0]).toEqual({ etiqueta: 'g0', n: null, motivo: 'PRIMARIA' });
        expect(r[1]?.motivo).toBe('PUBLICADA');
    });
    it('una sola celda primaria dispara complementaria sobre la mas pequena publicada', () => {
        const r = suprimirCeldas(celdas([2, 7, 6, 12]));
        const suprimidas = r.filter((c) => c.n === null);
        expect(suprimidas).toHaveLength(2);
        expect(r[0]?.motivo).toBe('PRIMARIA');
        // La mas pequena publicada (6) debe quedar complementaria, no el 7.
        expect(r[2]?.motivo).toBe('COMPLEMENTARIA');
        expect(r[1]?.n).toBe(7);
    });
    it('dos o mas primarias no agregan complementaria extra', () => {
        const r = suprimirCeldas(celdas([1, 2, 8, 9]));
        expect(r.filter((c) => c.motivo === 'COMPLEMENTARIA')).toHaveLength(0);
        expect(r.filter((c) => c.n === null)).toHaveLength(2);
    });
    it('ningun valor suprimido aparece en claro en el resultado publicado', () => {
        const r = suprimirCeldas(celdas([3, 20, 30]));
        for (const c of r) {
            if (c.motivo !== 'PUBLICADA')
                expect(c.n).toBeNull();
        }
    });
    it('k explicito distinto del default se respeta', () => {
        const r = suprimirCeldas(celdas([6, 8]), 10);
        expect(r.every((c) => c.n === null || c.n >= 10)).toBe(true);
    });
});
describe('QA B/C/D: supresion aplicada al export', () => {
    it('export de celdas suprimidas no contiene el valor oculto', () => {
        const publicadas = suprimirCeldas(celdas([2, 15, 40]));
        const csv = exportarCsv(['etiqueta', 'n', 'motivo'], publicadas.map((c) => [c.etiqueta, c.n, c.motivo]));
        expect(csv).not.toMatch(/,2,/);
        expect(csv).toContain('PRIMARIA');
    });
    it('el total visible no permite deducir el valor suprimido (complementaria activa)', () => {
        const entrada = celdas([3, 10, 12]);
        const total = entrada.reduce((a, c) => a + c.n, 0);
        const publicadas = suprimirCeldas(entrada);
        const visibles = publicadas.filter((c) => c.n !== null).reduce((a, c) => a + (c.n ?? 0), 0);
        // Con una sola primaria y complementaria, existen al menos dos celdas ocultas:
        // la diferencia total - visibles no identifica un unico valor.
        expect(publicadas.filter((c) => c.n === null).length).toBeGreaterThanOrEqual(2);
        expect(total - visibles).toBeGreaterThan(0);
    });
});
//# sourceMappingURL=k-supresion.test.js.map