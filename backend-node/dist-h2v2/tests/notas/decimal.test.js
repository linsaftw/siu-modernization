/**
 * Pruebas del Decimal exacto del modulo notas (sin equivalente Java directo: cubre BigDecimal
 * usado en NotasService y ValorNota). Sin base de datos.
 */
import { describe, expect, it } from 'vitest';
import { Decimal } from '../../src/modules/notas/decimal.js';
import { actorDesde, NotasActor } from '../../src/modules/notas/actor.js';
import { NotasError } from '../../src/modules/notas/errores.js';
describe('Decimal (BigDecimal equivalente)', () => {
    it('compareTo ignora la escala y setScale conserva el valor', () => {
        expect(Decimal.parse('7.5').compareTo(Decimal.parse('7.50'))).toBe(0);
        expect(Decimal.parse('-0.5').compareTo(Decimal.parse('0'))).toBe(-1);
        expect(Decimal.parse('7.5').setScale(2).toPlainString()).toBe('7.50');
    });
    it('setScale sin redondeo lanza como UNNECESSARY', () => {
        expect(() => Decimal.parse('7.55').setScale(1)).toThrow(RangeError);
    });
    it('escalaSinCeros cuenta solo decimales significativos', () => {
        expect(Decimal.parse('7.500').escalaSinCeros()).toBe(1);
        // Igual que Java: new BigDecimal("10").stripTrailingZeros().scale() == -1 (ValorNota.java:29).
        expect(Decimal.parse('10').escalaSinCeros()).toBe(-1);
        expect(Decimal.parse('0.00').escalaSinCeros()).toBe(0);
    });
    it('toPlainString no usa notacion cientifica ni pierde ceros de escala', () => {
        expect(Decimal.parse('0.05').toPlainString()).toBe('0.05');
        expect(Decimal.parse('-3.10').toPlainString()).toBe('-3.10');
        expect(Decimal.parse('100').setScale(0).toPlainString()).toBe('100');
    });
    it('rechaza texto que no es decimal plano', () => {
        expect(() => Decimal.parse('1e1')).toThrow(RangeError);
        expect(() => Decimal.parse('7,5')).toThrow(RangeError);
    });
});
describe('NotasActor (tenant y roles)', () => {
    it('UUID de tenant determinista: UUID(0, institucion)', () => {
        const actor = new NotasActor('u', 10n, new Set(['ADMIN']));
        expect(actor.institucionId()).toBe('00000000-0000-0000-0000-00000000000a');
        expect(actor.institucionCodigo()).toBe('10');
    });
    it('sin sesion: 401; sin tenant: 403 SIN_INSTITUCION; tenant invalido: 403 INSTITUCION_INVALIDA', () => {
        const codigo = (fn) => {
            try {
                fn();
            }
            catch (error) {
                return error instanceof NotasError ? `${error.estado} ${error.codigo}` : 'otro';
            }
            return 'ok';
        };
        expect(codigo(() => actorDesde(undefined))).toBe('401 NO_AUTENTICADO');
        expect(codigo(() => actorDesde({ usuario: 'u', institucion: undefined, roles: ['DOCENTE'] })))
            .toBe('403 SIN_INSTITUCION');
        expect(codigo(() => actorDesde({ usuario: 'u', institucion: 'abc', roles: ['DOCENTE'] })))
            .toBe('403 INSTITUCION_INVALIDA');
    });
    it('exigir deniega con 403 ROL_NO_PERMITIDO', () => {
        const alumno = new NotasActor('a', 1n, new Set(['ALUMNO']));
        expect(() => alumno.exigir('DOCENTE', 'ADMIN')).toThrow(NotasError);
        expect(() => alumno.exigir('ALUMNO')).not.toThrow();
    });
});
//# sourceMappingURL=decimal.test.js.map