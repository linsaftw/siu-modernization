/** Umbral de supresion estadistica: grupos con menos de K personas no se exponen. */
export const K_SUPRESION = 5;

export interface Celda {
  readonly etiqueta: string;
  readonly n: number;
}

export interface CeldaPublicada {
  readonly etiqueta: string;
  /** null = suprimida (primaria o complementaria). */
  readonly n: number | null;
  readonly motivo: 'PUBLICADA' | 'PRIMARIA' | 'COMPLEMENTARIA';
}

/**
 * Supresion k<K con supresion complementaria: si una sola celda queda suprimida,
 * se suprime ademas la celda publicada mas pequena para que el total no permita
 * deducir el valor oculto. Se usa tanto en el informe como en el export y filtros.
 */
export function suprimirCeldas(celdas: readonly Celda[], k: number = K_SUPRESION): CeldaPublicada[] {
  const primaria = celdas.map((c) => c.n < k);
  let suprimidas = primaria.filter(Boolean).length;
  const resultado = celdas.map((c, i): CeldaPublicada =>
    primaria[i]
      ? { etiqueta: c.etiqueta, n: null, motivo: 'PRIMARIA' }
      : { etiqueta: c.etiqueta, n: c.n, motivo: 'PUBLICADA' },
  );
  if (suprimidas === 1) {
    let mejor = -1;
    resultado.forEach((c, i) => {
      if (c.n !== null && (mejor === -1 || c.n < (resultado[mejor]?.n ?? Infinity))) mejor = i;
    });
    if (mejor >= 0) {
      const actual = resultado[mejor];
      if (actual) resultado[mejor] = { etiqueta: actual.etiqueta, n: null, motivo: 'COMPLEMENTARIA' };
      suprimidas += 1;
    }
  }
  return resultado;
}
