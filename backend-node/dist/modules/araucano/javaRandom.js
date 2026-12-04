/**
 * Port exacto de java.util.Random (LCG de 48 bits). La fuente sintetica del oraculo Java usa
 * new Random(2027); reproducir la misma secuencia garantiza filas identicas entre backends.
 * Usa BigInt porque el estado de 48 bits no entra en un number de punto flotante sin perder bits.
 */
const MULTIPLICADOR = 0x5deece66dn;
const INCREMENTO = 0xbn;
const MASCARA = (1n << 48n) - 1n;
export class JavaRandom {
    semilla;
    constructor(semilla) {
        this.semilla = (semilla ^ MULTIPLICADOR) & MASCARA;
    }
    siguiente(bits) {
        this.semilla = (this.semilla * MULTIPLICADOR + INCREMENTO) & MASCARA;
        return Number(BigInt.asIntN(32, this.semilla >> BigInt(48 - bits)));
    }
    /** Equivale a Random.nextInt(). */
    nextInt() {
        return this.siguiente(32);
    }
    /** Equivale a Random.nextInt(bound) para bound > 0 (mismo rechazo de sesgo que Java). */
    nextIntAcotado(bound) {
        if (!Number.isInteger(bound) || bound <= 0) {
            throw new RangeError(`bound debe ser entero positivo: ${bound}`);
        }
        if ((bound & -bound) === bound) {
            return Number((BigInt(bound) * BigInt(this.siguiente(31))) >> 31n);
        }
        let bits;
        let val;
        do {
            bits = this.siguiente(31);
            val = bits % bound;
        } while (bits - val + (bound - 1) > 0x7fffffff);
        return val;
    }
}
//# sourceMappingURL=javaRandom.js.map