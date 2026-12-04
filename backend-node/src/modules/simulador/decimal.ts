/**
 * Decimal exacto del simulador W03 (equivalente a BigDecimal de Java en los caminos que usa el calculo).
 * Representacion: valor no escalado (bigint) + escala. Nunca float para operar.
 * Redondeo: HALF_UP (mitad hacia afuera de cero, como Java) y CEILING (hacia +infinito).
 */

const PATRON = /^([+-]?)(\d+)(?:\.(\d+))?$/;

export type Modo = 'HALF_UP' | 'CEILING';

function p10(n: number): bigint {
  return 10n ** BigInt(n);
}

/** n / d redondeado HALF_UP (mitad lejos de cero). d distinto de cero. */
function divHalfUp(n: bigint, d: bigint): bigint {
  const signo = (n < 0n) !== (d < 0n) ? -1n : 1n;
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  let q = an / ad;
  if (2n * (an % ad) >= ad) {
    q += 1n;
  }
  return signo * q;
}

/** n / d con d > 0 redondeado hacia +infinito. */
function divTecho(n: bigint, d: bigint): bigint {
  const q = n / d;
  return n % d !== 0n && n > 0n ? q + 1n : q;
}

export class Dec {
  private constructor(readonly u: bigint, readonly s: number) {}

  /** Parsea un decimal plano (signo opcional, punto decimal). Lanza RangeError si no lo es. */
  static of(texto: string): Dec {
    const m = PATRON.exec(texto.trim());
    if (m === null) {
      throw new RangeError(`decimal invalido: ${texto}`);
    }
    const frac = m[3] ?? '';
    return new Dec(BigInt(`${m[1] ?? ''}${m[2] ?? '0'}${frac}`), frac.length);
  }

  static entero(n: number): Dec {
    return new Dec(BigInt(n), 0);
  }

  private aEscala(n: number): bigint {
    return this.u * p10(n - this.s);
  }

  add(otro: Dec): Dec {
    const s = Math.max(this.s, otro.s);
    return new Dec(this.aEscala(s) + otro.aEscala(s), s);
  }

  sub(otro: Dec): Dec {
    const s = Math.max(this.s, otro.s);
    return new Dec(this.aEscala(s) - otro.aEscala(s), s);
  }

  mul(otro: Dec): Dec {
    return new Dec(this.u * otro.u, this.s + otro.s);
  }

  /** Equivalente a BigDecimal.divide(otro, escala, HALF_UP). */
  dividir(otro: Dec, escala: number): Dec {
    if (otro.u === 0n) {
      throw new RangeError('division por cero');
    }
    return new Dec(divHalfUp(this.u * p10(otro.s + escala), otro.u * p10(this.s)), escala);
  }

  /** Igual que BigDecimal.compareTo: compara valor, ignora escala. */
  compareTo(otro: Dec): number {
    const s = Math.max(this.s, otro.s);
    const a = this.aEscala(s);
    const b = otro.aEscala(s);
    if (a === b) {
      return 0;
    }
    return a < b ? -1 : 1;
  }

  signum(): number {
    if (this.u === 0n) {
      return 0;
    }
    return this.u < 0n ? -1 : 1;
  }

  /** Equivalente a setScale(n, modo). */
  setScale(n: number, modo: Modo = 'HALF_UP'): Dec {
    if (n >= this.s) {
      return new Dec(this.aEscala(n), n);
    }
    const d = p10(this.s - n);
    return new Dec(modo === 'HALF_UP' ? divHalfUp(this.u, d) : divTecho(this.u, d), n);
  }

  /** Equivalente a BigDecimal.toPlainString(). */
  toPlainString(): string {
    const negativo = this.u < 0n;
    const absoluto = negativo ? -this.u : this.u;
    let texto: string;
    if (this.s <= 0) {
      texto = (absoluto * p10(-this.s)).toString();
    } else {
      const digitos = absoluto.toString().padStart(this.s + 1, '0');
      texto = `${digitos.slice(0, -this.s)}.${digitos.slice(-this.s)}`;
    }
    return negativo ? `-${texto}` : texto;
  }

  /** Equivalente a stripTrailingZeros().toPlainString(): forma canonica para el hash. */
  textoCanonico(): string {
    let texto = this.toPlainString();
    if (texto.includes('.')) {
      texto = texto.replace(/0+$/, '').replace(/\.$/, '');
    }
    return texto;
  }

  /** Borde JSON: en Java un BigDecimal serializa como numero. No se usa para calcular. */
  toJSON(): number {
    return Number(this.toPlainString());
  }
}
