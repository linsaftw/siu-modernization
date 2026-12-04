import { describe, expect, it } from 'vitest';
import { calcularRetencion, formatearPorcentaje, hashEntrada } from '../../src/modules/planning/calculo/retencion.js';
import { importarCohorte } from '../../src/modules/planning/csv/importarCohorte.js';
import { escaparCelda, exportarCsv } from '../../src/modules/planning/csv/exportarCsv.js';
import { suprimirCeldas } from '../../src/modules/planning/informes/supresion.js';
function cohorte(elegibles, continuan, noElegibles = 0) {
    const filas = [];
    for (let i = 0; i < elegibles; i++)
        filas.push({ studentId: `E${i}`, eligible: true, continues: i < continuan });
    for (let i = 0; i < noElegibles; i++)
        filas.push({ studentId: `N${i}`, eligible: false, continues: true });
    return filas;
}
describe('calculo de retencion (B01)', () => {
    it('100 elegibles / 72 continuan = 72,00% exacto', () => {
        const r = calcularRetencion(cohorte(100, 72));
        expect(r.estado).toBe('OK');
        expect(r.porcentaje).toBe('72,00%');
        expect(r.ratio).toBe(0.72);
        expect(r.noContinuan).toBe(28);
    });
    it('no elegibles quedan fuera del denominador', () => {
        const r = calcularRetencion(cohorte(100, 72, 50));
        expect(r.elegibles).toBe(100);
        expect(r.porcentaje).toBe('72,00%');
    });
    it('elegible con continues UNKNOWN da NEEDS_DATA sin ratio', () => {
        const filas = [...cohorte(10, 5), { studentId: 'X', eligible: true, continues: null }];
        const r = calcularRetencion(filas);
        expect(r.estado).toBe('NEEDS_DATA');
        expect(r.ratio).toBeNull();
        expect(r.porcentaje).toBeNull();
        expect(r.desconocidos).toBe(1);
    });
    it('cero elegibles da NOT_APPLICABLE', () => {
        const r = calcularRetencion(cohorte(0, 0, 3));
        expect(r.estado).toBe('NOT_APPLICABLE');
        expect(r.ratio).toBeNull();
    });
    it('formatea 2/3 como 66,67% con redondeo entero', () => {
        expect(formatearPorcentaje(2, 3)).toBe('66,67%');
    });
    it('hash independiente del orden de entrada', () => {
        const a = cohorte(5, 3);
        const b = [...a].reverse();
        expect(hashEntrada(a)).toBe(hashEntrada(b));
        expect(hashEntrada(a)).not.toBe(hashEntrada(cohorte(5, 4)));
    });
});
describe('import CSV (B01)', () => {
    it('acepta fila valida y UNKNOWN vacio', () => {
        const r = importarCohorte('student_id,eligible,continues\nA1,1,1\nA2,1,\nA3,0,0\n');
        expect(r.ok).toBe(true);
        expect(r.filas).toHaveLength(3);
        expect(r.filas[1]?.continues).toBeNull();
    });
    it('duplicado identico es idempotente', () => {
        const r = importarCohorte('student_id,eligible,continues\nA1,1,1\nA1,1,1\n');
        expect(r.ok).toBe(true);
        expect(r.filas).toHaveLength(1);
        expect(r.duplicadosIdenticos).toBe(1);
    });
    it('duplicado conflictivo bloquea con linea exacta', () => {
        const r = importarCohorte('student_id,eligible,continues\nA1,1,1\nA1,1,0\n');
        expect(r.ok).toBe(false);
        expect(r.errores).toEqual([{ linea: 3, codigo: 'DUPLICADO_CONFLICTIVO', detalle: 'student_id repetido con valores distintos' }]);
    });
    it('rechaza eligible invalido y cabecera incorrecta', () => {
        expect(importarCohorte('student_id,eligible,continues\nA1,2,1\n').errores[0]?.codigo).toBe('FILA_INVALIDA');
        expect(importarCohorte('id,eligible,continues\nA1,1,1\n').errores[0]?.codigo).toBe('CABECERA_INVALIDA');
    });
});
describe('export y CSV injection (B03)', () => {
    it('neutraliza formulas con apostrofo', () => {
        expect(escaparCelda('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
        expect(exportarCsv(['a'], [['=HYPERLINK("x")']])).toBe('a\n"\'=HYPERLINK(""x"")"\n');
        expect(escaparCelda('+1')).toBe("'+1");
        expect(escaparCelda('@SUM(A1)')).toBe("'@SUM(A1)");
    });
    it('exporta cabecera y filas con LF final', () => {
        expect(exportarCsv(['a', 'b'], [['x', null], [1, 'y,z']])).toBe('a,b\nx,\n1,"y,z"\n');
    });
});
describe('supresion k<5 (B02)', () => {
    it('suprime primaria y complementaria cuando queda una sola oculta', () => {
        const r = suprimirCeldas([
            { etiqueta: 'a', n: 2 },
            { etiqueta: 'b', n: 40 },
            { etiqueta: 'c', n: 7 },
        ]);
        expect(r.map((c) => c.motivo)).toEqual(['PRIMARIA', 'PUBLICADA', 'COMPLEMENTARIA']);
        expect(r.filter((c) => c.n === null)).toHaveLength(2);
    });
    it('no suprime complementaria si ninguna celda esta bajo k', () => {
        expect(suprimirCeldas([{ etiqueta: 'a', n: 10 }, { etiqueta: 'b', n: 20 }]).every((c) => c.n !== null)).toBe(true);
    });
});
//# sourceMappingURL=calculo.test.js.map