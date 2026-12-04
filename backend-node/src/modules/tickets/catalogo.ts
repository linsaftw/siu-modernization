/**
 * Catalogo de chequeos sinteticos (port de CheckCatalog.java y SyntheticCheck.java).
 * buggy reproduce el comportamiento defectuoso actual; fixed es la variante corregida que el
 * paso PATCH registra y GREEN_TEST verifica. Datos sinteticos unicamente.
 *
 * Los numeros se tratan como texto decimal (nunca float), igual que BigDecimal en Java.
 */

export interface ChequeoSintetico {
  readonly id: string;
  readonly description: string;
  readonly buggy: (entrada: string) => string;
  readonly fixed: (entrada: string) => string;
}

/** Excepcion con el nombre de la excepcion Java equivalente, para la evidencia de etapa. */
export class ErrorChequeo extends Error {
  constructor(readonly nombreJava: string, mensaje: string) {
    super(mensaje);
    this.name = nombreJava;
  }
}

const DECIMAL_PLANO = /^([+-])?(\d+)(?:\.(\d+))?$/;
const ENTERO_JAVA = /^[+-]?\d+$/;

/**
 * Redondeo a una decimal sobre texto. mode DOWN trunca hacia cero; HALF_UP redondea
 * la mitad hacia afuera de cero (como RoundingMode.HALF_UP de Java).
 */
export function redondearUnDecimal(entrada: string, modo: 'DOWN' | 'HALF_UP'): string {
  const m = DECIMAL_PLANO.exec(entrada);
  if (m === null) {
    throw new ErrorChequeo('NumberFormatException', `valor decimal invalido: ${entrada}`);
  }
  const negativo = m[1] === '-';
  const entero = m[2] ?? '0';
  const fraccion = m[3] ?? '';
  const primera = fraccion[0] ?? '0';
  const segunda = fraccion[1] ?? '0';
  const subir = modo === 'HALF_UP' && segunda >= '5';
  const magnitud = BigInt(entero + primera) + (subir ? 1n : 0n);
  const digitos = magnitud.toString();
  const parteEntera = digitos.length > 1 ? digitos.slice(0, -1) : '0';
  const parteDecimal = digitos.slice(-1);
  const sinSigno = `${parteEntera}.${parteDecimal}`;
  const cero = magnitud === 0n;
  return negativo && !cero ? `-${sinSigno}` : sinSigno;
}

/** String.split(";") de Java: descarta los vacios finales. */
function splitJava(entrada: string, separador: string): string[] {
  const partes = entrada.split(separador);
  while (partes.length > 0 && partes[partes.length - 1] === '') {
    partes.pop();
  }
  return partes;
}

function enteroJava(texto: string): number {
  const limpio = texto.trim();
  const valor = Number(limpio);
  if (!ENTERO_JAVA.test(limpio) || !Number.isSafeInteger(valor) || valor > 2147483647 || valor < -2147483648) {
    throw new ErrorChequeo('NumberFormatException', `For input string: "${texto}"`);
  }
  return valor;
}

function indice(partes: readonly string[], i: number): string {
  const valor = partes[i];
  if (valor === undefined) {
    throw new ErrorChequeo('ArrayIndexOutOfBoundsException', `Index ${i} out of bounds for length ${partes.length}`);
  }
  return valor;
}

const CHEQUEOS: readonly ChequeoSintetico[] = [
  {
    id: 'notas.redondeo.media-hacia-arriba',
    description: 'Redondeo de nota a una decimal, mitad hacia arriba (datos sinteticos)',
    buggy: (entrada) => redondearUnDecimal(entrada, 'DOWN'),
    fixed: (entrada) => redondearUnDecimal(entrada, 'HALF_UP'),
  },
  {
    id: 'cupos.ultimo-cupo',
    description: "Admitidos para entrada 'cupos;solicitudes' sin sobreventa (datos sinteticos)",
    buggy: (entrada) => indice(splitJava(entrada, ';'), 1).trim(),
    fixed: (entrada) => {
      const partes = splitJava(entrada, ';');
      const cupos = enteroJava(indice(partes, 0));
      const solicitudes = enteroJava(indice(partes, 1));
      return String(Math.min(cupos, solicitudes));
    },
  },
];

const POR_ID: ReadonlyMap<string, ChequeoSintetico> = new Map(CHEQUEOS.map((c) => [c.id, c]));

export function buscarChequeo(id: string): ChequeoSintetico | undefined {
  return POR_ID.get(id);
}
