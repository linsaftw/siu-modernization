import { describe, expect, it } from 'vitest';
import { buscarChequeo, redondearUnDecimal } from '../../src/modules/tickets/catalogo.js';
import { esTerminal, etapaSiguiente, severidadDe } from '../../src/modules/tickets/dominio.js';
function nombreDeError(fn) {
    try {
        fn();
    }
    catch (error) {
        return error instanceof Error ? error.name : 'desconocido';
    }
    return 'sin error';
}
describe('redondeo a una decimal (BigDecimal de Java, sin float)', () => {
    it('DOWN trunca hacia cero', () => {
        expect(redondearUnDecimal('6.45', 'DOWN')).toBe('6.4');
        expect(redondearUnDecimal('6.99', 'DOWN')).toBe('6.9');
        expect(redondearUnDecimal('-6.45', 'DOWN')).toBe('-6.4');
        expect(redondearUnDecimal('0.04', 'DOWN')).toBe('0.0');
        expect(redondearUnDecimal('6', 'DOWN')).toBe('6.0');
    });
    it('HALF_UP redondea la mitad hacia afuera de cero', () => {
        expect(redondearUnDecimal('6.45', 'HALF_UP')).toBe('6.5');
        expect(redondearUnDecimal('6.44', 'HALF_UP')).toBe('6.4');
        expect(redondearUnDecimal('6.5', 'HALF_UP')).toBe('6.5');
        expect(redondearUnDecimal('9.95', 'HALF_UP')).toBe('10.0');
        expect(redondearUnDecimal('-6.45', 'HALF_UP')).toBe('-6.5');
        expect(redondearUnDecimal('-0.04', 'HALF_UP')).toBe('0.0');
    });
    it('rechaza texto que no es decimal plano', () => {
        expect(() => redondearUnDecimal('seis', 'DOWN')).toThrow();
        expect(() => redondearUnDecimal(' 6.4', 'HALF_UP')).toThrow();
    });
});
describe('catalogo de chequeos sinteticos', () => {
    const redondeo = buscarChequeo('notas.redondeo.media-hacia-arriba');
    const cupos = buscarChequeo('cupos.ultimo-cupo');
    it('expone los dos chequeos del oraculo y ningun otro', () => {
        expect(redondeo).toBeDefined();
        expect(cupos).toBeDefined();
        expect(buscarChequeo('no.existe')).toBeUndefined();
    });
    it('redondeo: buggy trunca, fixed redondea', () => {
        expect(redondeo?.buggy('6.45')).toBe('6.4');
        expect(redondeo?.fixed('6.45')).toBe('6.5');
    });
    it('cupos: buggy toma el segundo valor, fixed toma el minimo', () => {
        expect(cupos?.buggy('1;3')).toBe('3');
        expect(cupos?.fixed('1;3')).toBe('1');
        expect(cupos?.fixed('5;2')).toBe('2');
    });
    it('cupos: falla igual que Java ante entradas mal formadas', () => {
        expect(nombreDeError(() => cupos?.buggy('1'))).toBe('ArrayIndexOutOfBoundsException');
        expect(nombreDeError(() => cupos?.fixed('a;1'))).toBe('NumberFormatException');
    });
});
describe('dominio del pipeline', () => {
    it('severidad ALTA si el titulo tiene una palabra critica (sin distinguir mayusculas)', () => {
        expect(severidadDe('Hay SOBREVENTA de cupos')).toBe('HIGH');
        expect(severidadDe('El sistema hace crash')).toBe('HIGH');
        expect(severidadDe('Se pierde una nota')).toBe('HIGH');
        expect(severidadDe('Nota 6,45 se redondea mal')).toBe('MEDIUM');
    });
    it('las etapas encadenan los estados en orden fijo', () => {
        const recorrido = ['NEW', 'TRIAGED', 'REPRODUCED', 'RED', 'PATCHED', 'GREEN', 'PR_DRAFTED'];
        for (let i = 0; i < recorrido.length - 1; i += 1) {
            expect(etapaSiguiente(recorrido[i])?.exito).toBe(recorrido[i + 1]);
        }
        expect(etapaSiguiente('PR_DRAFTED')).toBeUndefined();
    });
    it('terminales: APPROVED, REJECTED y FAILED', () => {
        expect(esTerminal('APPROVED')).toBe(true);
        expect(esTerminal('REJECTED')).toBe(true);
        expect(esTerminal('FAILED')).toBe(true);
        expect(esTerminal('PR_DRAFTED')).toBe(false);
    });
});
//# sourceMappingURL=catalogo.test.js.map