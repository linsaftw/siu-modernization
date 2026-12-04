/** Paridad del generador con java.util.Random (la fuente sintetica depende de su secuencia exacta). */
import { describe, expect, it } from 'vitest';
import { JavaRandom } from '../../src/modules/araucano/javaRandom.js';
describe('JavaRandom (paridad con java.util.Random)', () => {
    it('nextInt() con semilla 42 coincide con la referencia de Java', () => {
        expect(new JavaRandom(42n).nextInt()).toBe(-1170105035);
    });
    it('nextInt(10) con semilla 42 coincide con la referencia de Java', () => {
        expect(new JavaRandom(42n).nextIntAcotado(10)).toBe(0);
    });
    it('nextIntAcotado devuelve valores en [0, bound) para bounds potencia de 2 y no potencia de 2', () => {
        const r = new JavaRandom(2027n);
        for (const bound of [2, 3, 4, 6, 10, 365]) {
            for (let i = 0; i < 500; i++) {
                const v = r.nextIntAcotado(bound);
                expect(v).toBeGreaterThanOrEqual(0);
                expect(v).toBeLessThan(bound);
            }
        }
    });
    it('rechaza bounds no positivos', () => {
        expect(() => new JavaRandom(1n).nextIntAcotado(0)).toThrow(RangeError);
        expect(() => new JavaRandom(1n).nextIntAcotado(-3)).toThrow(RangeError);
    });
});
//# sourceMappingURL=javaRandom.test.js.map