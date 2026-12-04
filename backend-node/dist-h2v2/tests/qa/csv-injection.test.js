import { describe, expect, it } from 'vitest';
import { escaparCelda, exportarCsv } from '../../src/modules/planning/csv/exportarCsv.js';
import { importarCohorte } from '../../src/modules/planning/csv/importarCohorte.js';
// QA independiente (slot 47): CSV injection sobre export e import de planificacion.
// Fixtures sinteticas. Cada payload debe quedar neutralizado (apostrofo) o rechazado.
const PAYLOADS_FORMULA = [
    '=HYPERLINK("http://evil.example/x","clic")',
    '+SUM(1,1)',
    '-2+3',
    '@SUM(A1:A2)',
    '\t=1+1',
    '\r=cmd',
];
describe('QA B/C/D: CSV injection en export', () => {
    it.each(PAYLOADS_FORMULA)('neutraliza formula %j con apostrofo al inicio', (payload) => {
        const celda = escaparCelda(payload);
        // La celda nunca debe empezar con un caracter de formula sin neutralizar.
        expect(/^[=+\-@\t\r]/.test(celda)).toBe(false);
        expect(celda.startsWith("'")).toBe(true);
    });
    it('una formula con comillas queda neutralizada y entrecomillada sin romper columnas', () => {
        const csv = exportarCsv(['etiqueta', 'valor'], [['=IF(1,"a","b")', 3]]);
        const lineas = csv.split('\n');
        expect(lineas[0]).toBe('etiqueta,valor');
        // Una sola fila de datos: la comilla no debe partir la linea en columnas extra.
        expect(lineas[1]).toBe(`"'=IF(1,""a"",""b"")",3`);
        expect(lineas).toHaveLength(3); // cabecera, fila, salto final
    });
    it('un salto de linea dentro de celda queda entrecomillado (no crea filas nuevas)', () => {
        const csv = exportarCsv(['x'], [['linea1\nlinea2']]);
        expect(csv).toBe('x\n"linea1\nlinea2"\n');
    });
    it('valores numericos negativos no se confunden con formulas de texto', () => {
        // Un numero negativo es dato de informe; el export lo serializa tal cual solo si es numerico.
        // Contrato actual: cualquier valor que empiece por "-" se neutraliza (criterio conservador).
        expect(escaparCelda('-5')).toBe("'-5");
    });
    it('null se exporta como celda vacia y no como texto "null"', () => {
        expect(escaparCelda(null)).toBe('');
        expect(exportarCsv(['a', 'b'], [[null, 'ok']])).toBe('a,b\n,ok\n');
    });
});
describe('QA B/C/D: CSV injection en import de cohorte', () => {
    it('rechaza student_id con caracteres de formula', () => {
        for (const id of ['=A1', '+1', '-1', '@x', 'a b']) {
            const r = importarCohorte(`student_id,eligible,continues\n${id},1,1\n`);
            expect(r.filas.some((f) => f.studentId === id)).toBe(false);
            expect(r.errores.length).toBeGreaterThan(0);
        }
    });
    it('rechaza comillas en filas (no se interpretan campos envueltos)', () => {
        const r = importarCohorte('student_id,eligible,continues\n"A1",1,1\n');
        expect(r.ok).toBe(false);
        expect(r.errores[0]?.codigo).toBe('FILA_INVALIDA');
    });
    it('rechaza cabecera distinta del contrato', () => {
        const r = importarCohorte('student_id,eligible,continues,=cmd\nA1,1,1,x\n');
        expect(r.ok).toBe(false);
        expect(r.errores[0]?.codigo).toBe('CABECERA_INVALIDA');
    });
    it('tamano excesivo se rechaza con LIMITE_EXCEDIDO antes de parsear', () => {
        const relleno = 'A'.repeat(2 * 1024 * 1024 + 1);
        const r = importarCohorte(`student_id,eligible,continues\n${relleno},1,1\n`);
        expect(r.ok).toBe(false);
        expect(r.errores[0]?.codigo).toBe('LIMITE_EXCEDIDO');
    });
});
//# sourceMappingURL=csv-injection.test.js.map