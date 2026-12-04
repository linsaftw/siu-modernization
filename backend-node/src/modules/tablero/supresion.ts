/**
 * Supresion estadistica del tablero W02 (k-anonimato de grupos agregados).
 *
 * Tres reglas, en este orden:
 *  1. Primaria: un grupo con poblacion < k no publica metricas (equivale a Supresion.java).
 *  2. Complementaria: si en un conjunto de grupos (marginal) queda exactamente UN grupo suprimido,
 *     el total del conjunto basta para despejarlo. Se suprime tambien el grupo visible de menor
 *     poblacion (desempate por clave) para que queden al menos dos ocultos.
 *  3. Herencia por filtros: un grupo publicado puede agregar varios subgrupos finos (por ejemplo
 *     materia = suma de turnos). Si cualquiera de esos subgrupos queda suprimido, el agregado
 *     tambien se suprime; si no, la diferencia entre el agregado y el subgrupo visible revelaria
 *     el subgrupo oculto.
 *
 * Las decisiones se toman sobre el universo completo de la institucion (y periodo, cuando aplica),
 * nunca sobre el subconjunto que devuelve un filtro. Asi un filtro no puede cambiar que celdas
 * estan ocultas y no sirve para restar consultas y despejar grupos.
 *
 * Limite conocido: sin total publicado, la regla complementaria es una cota practica, no una
 * prueba formal. Pendiente ADR de privacidad y pruebas de ataque por diferencias (ver
 * docs/node/test-map-tablero.md).
 */

export const K_MINIMO_NORMATIVO = 5;

/** Celda de un conjunto marginal: clave estable y poblacion que cuenta para k. */
export interface Celda {
  readonly clave: string;
  readonly poblacion: number;
}

export interface DecisionSupresion {
  /** Todas las claves ocultas: primarias, complementarias y precargadas. */
  readonly suprimidas: ReadonlySet<string>;
  /** Solo las ocultas por poblacion menor que k. */
  readonly primarias: ReadonlySet<string>;
  /** Solo las ocultas por la regla complementaria. */
  readonly complementarias: ReadonlySet<string>;
}

export function validarK(k: number): number {
  if (!Number.isInteger(k) || k < K_MINIMO_NORMATIVO) {
    throw new RangeError(`k debe ser un entero >= ${K_MINIMO_NORMATIVO}: ${k}`);
  }
  return k;
}

/**
 * Decide que celdas de un conjunto marginal quedan ocultas.
 * `precargadas` son claves ocultas por otra causa (herencia de subgrupos); cuentan como ocultas
 * para la regla complementaria.
 */
export function decidirSupresion(
  celdas: readonly Celda[],
  k: number,
  precargadas: ReadonlySet<string> = new Set(),
): DecisionSupresion {
  validarK(k);
  const claves = new Set<string>();
  for (const celda of celdas) {
    if (claves.has(celda.clave)) {
      throw new Error(`clave duplicada en el conjunto marginal: ${celda.clave}`);
    }
    claves.add(celda.clave);
    if (!Number.isFinite(celda.poblacion) || celda.poblacion < 0) {
      throw new RangeError(`poblacion invalida en ${celda.clave}`);
    }
  }

  const primarias = new Set<string>();
  for (const celda of celdas) {
    if (celda.poblacion < k) {
      primarias.add(celda.clave);
    }
  }
  const suprimidas = new Set<string>([...primarias, ...precargadas]);
  const complementarias = new Set<string>();

  if (suprimidas.size === 1 && celdas.length >= 2) {
    const candidata = celdas
      .filter((celda) => !suprimidas.has(celda.clave))
      .sort((a, b) => a.poblacion - b.poblacion || compararClaves(a.clave, b.clave))[0];
    if (candidata !== undefined) {
      suprimidas.add(candidata.clave);
      complementarias.add(candidata.clave);
    }
  }

  return { suprimidas, primarias, complementarias };
}

/** Orden por codigo de punto (no locale), estable y reproducible entre plataformas. */
export function compararClaves(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}
