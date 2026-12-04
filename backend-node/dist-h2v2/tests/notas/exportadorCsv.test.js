/** Port de ExportadorCsvTest.java (sin base de datos). */
import { describe, expect, it } from 'vitest';
import { celda, escaparFormula, generarCsv } from '../../src/modules/notas/exportadorCsv.js';
describe('ExportadorCsv (port de ExportadorCsvTest)', () => {
    it('neutralizaFormulasConApostrofeYCitaLasComillas', () => {
        const csv = generarCsv(['inscripcion_id', 'valor'], [['=HYPERLINK("http://evil.example")', '7,5']], true);
        expect(csv).toBe('inscripcion_id;valor\r\n"\'=HYPERLINK(""http://evil.example"")";7,5\r\n');
    });
    it('cubreTodosLosPrefijosPeligrosos', () => {
        for (const prefijo of ['+1', '-1', '@SUM(A1)', '\tX', '\rX']) {
            expect(escaparFormula(prefijo)).toBe(`'${prefijo}`);
        }
        expect(escaparFormula('7,50')).toBe('7,50');
        expect(escaparFormula('')).toBe('');
    });
    it('usaComaComoSeparadorSinComillasInnecesarias', () => {
        expect(generarCsv(['a', 'b'], [['INS-1', '7.50']], false)).toBe('a,b\r\nINS-1,7.50\r\n');
    });
    it('citaCeldasConSeparadorYSaltosDeLinea', () => {
        expect(celda('x;y', ';')).toBe('"x;y"');
        expect(celda('x\ny', ',')).toBe('"x\ny"');
    });
});
//# sourceMappingURL=exportadorCsv.test.js.map