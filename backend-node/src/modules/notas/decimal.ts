/**
 * Decimal exacto para notas y limites de escala (equivalente a BigDecimal de Java).
 * Representacion: valor no escalado (bigint) + escala. Nunca se usa float ni Number para
 * operar: Number solo aparece en el borde JSON de la vista por comision (ver servicio/index).
 */

const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;

function pow10(n: number): bigint {
  return 10n ** BigInt(n);
}

export class Decimal {
  readonly unscaled: bigint;
  readonly scale: number;

  private constructor(unscaled: bigint, scale: number) {
    this.unscaled = unscaled;
    this.scale = scale;
  }

  /** Parsea digitos con signo opcional y punto decimal. Lanza RangeError si no es decimal plano. */
  static parse(texto: string): Decimal {
    const m = DECIMAL.exec(texto);
    if (m === null) {
      throw new RangeError('decimal invalido');
    }
    const frac = m[3] ?? '';
    return new Decimal(BigInt(`${m[1] ?? ''}${m[2] ?? '0'}${frac}`), frac.length);
  }

  signum(): number {
    if (this.unscaled === 0n) {
      return 0;
    }
    return this.unscaled < 0n ? -1 : 1;
  }

  /** Igual que BigDecimal.compareTo: compara valor, ignora la escala. */
  compareTo(otro: Decimal): number {
    const escala = Math.max(this.scale, otro.scale);
    const a = this.unscaled * pow10(escala - this.scale);
    const b = otro.unscaled * pow10(escala - otro.scale);
    if (a === b) {
      return 0;
    }
    return a < b ? -1 : 1;
  }

  /** Equivalente a setScale(n, RoundingMode.UNNECESSARY): lanza si habria que redondear. */
  setScale(nueva: number): Decimal {
    if (nueva >= this.scale) {
      return new Decimal(this.unscaled * pow10(nueva - this.scale), nueva);
    }
    const divisor = pow10(this.scale - nueva);
    if (this.unscaled % divisor !== 0n) {
      throw new RangeError('redondeo necesario (UNNECESSARY)');
    }
    return new Decimal(this.unscaled / divisor, nueva);
  }

  /** Equivalente a stripTrailingZeros().scale(). */
  escalaSinCeros(): number {
    if (this.unscaled === 0n) {
      return 0;
    }
    let u = this.unscaled < 0n ? -this.unscaled : this.unscaled;
    let s = this.scale;
    while (u % 10n === 0n) {
      u /= 10n;
      s -= 1;
    }
    return s;
  }

  /**
   * Solo para el borde JSON de la vista por comision, que en Java serializa BigDecimal como
   * numero. No se usa para calculos.
   */
  aNumeroJson(): number {
    return Number(this.toPlainString());
  }

  /** Equivalente a BigDecimal.toPlainString(). */
  toPlainString(): string {
    const negativo = this.unscaled < 0n;
    const absoluto = negativo ? -this.unscaled : this.unscaled;
    let texto: string;
    if (this.scale <= 0) {
      texto = (absoluto * pow10(-this.scale)).toString();
    } else {
      const digitos = absoluto.toString().padStart(this.scale + 1, '0');
      texto = `${digitos.slice(0, -this.scale)}.${digitos.slice(-this.scale)}`;
    }
    return negativo ? `-${texto}` : texto;
  }
}
