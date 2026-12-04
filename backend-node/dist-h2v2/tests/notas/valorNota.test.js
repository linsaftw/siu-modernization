/** Port de ValorNotaTest.java (sin base de datos). */
import { describe, expect, it } from 'vitest';
import { Decimal } from '../../src/modules/notas/decimal.js';
import { NotasError } from '../../src/modules/notas/errores.js';
import { formatearNota, parsearNota } from '../../src/modules/notas/valorNota.js';
function escala(decimales) {
    return { minimo: Decimal.parse('0'), maximo: Decimal.parse('10'), decimales };
}
function codigoDe(fn) {
    try {
        fn();
    }
    catch (error) {
        if (error instanceof NotasError) {
            return error.codigo;
        }
        throw error;
    }
    throw new Error('se esperaba NotasError');
}
describe('ValorNota (port de ValorNotaTest)', () => {
    it('aceptaComaYPuntoComoSeparadorDecimal', () => {
        const e = escala(2);
        expect(parsearNota('7,5', e).compareTo(Decimal.parse('7.50'))).toBe(0);
        expect(parsearNota('7.50', e).compareTo(Decimal.parse('7.50'))).toBe(0);
        expect(parsearNota(' 10 ', e).compareTo(Decimal.parse('10.00'))).toBe(0);
    });
    it('devuelveSiempreLosDecimalesDeLaEscala', () => {
        expect(parsearNota('7', escala(1)).toPlainString()).toBe('7.0');
        expect(parsearNota('7', escala(2)).toPlainString()).toBe('7.00');
        expect(parsearNota('0', escala(0)).toPlainString()).toBe('0');
    });
    it.each(['7.55', '7,55'])('rechazaMasDecimalesQueLaEscala(%s)', (crudo) => {
        expect(codigoDe(() => parsearNota(crudo, escala(1)))).toBe('NOTA_DECIMALES');
    });
    it.each(['11', '10,01', '-1', '-0,5'])('rechazaFueraDeRangoONegativos(%s)', (crudo) => {
        expect(codigoDe(() => parsearNota(crudo, escala(2))))
            .toBe(crudo.startsWith('-') ? 'NOTA_FORMATO' : 'NOTA_FUERA_DE_RANGO');
    });
    it.each(['1.000,5', '1e1', 'abc', '7,', ',5', '7;5', '1,2,3'])('rechazaFormatosAmbiguosOCientificos(%s)', (crudo) => {
        expect(codigoDe(() => parsearNota(crudo, escala(2)))).toBe('NOTA_FORMATO');
    });
    it('rechazaVacio', () => {
        expect(codigoDe(() => parsearNota(null, escala(1)))).toBe('NOTA_VACIA');
        expect(codigoDe(() => parsearNota('   ', escala(1)))).toBe('NOTA_VACIA');
    });
    it('formateaConComaOPunto', () => {
        expect(formatearNota(Decimal.parse('7.5'), 1, true)).toBe('7,5');
        expect(formatearNota(Decimal.parse('7.5'), 2, false)).toBe('7.50');
        expect(formatearNota(Decimal.parse('10'), 1, true)).toBe('10,0');
    });
});
//# sourceMappingURL=valorNota.test.js.map