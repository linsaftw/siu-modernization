/** Umbral de supresion estadistica: grupos con menos de K personas no se exponen. */
export const K_SUPRESION = 5;
/**
 * Supresion k<K con supresion complementaria: si una sola celda queda suprimida,
 * se suprime ademas la celda publicada mas pequena para que el total no permita
 * deducir el valor oculto. Se usa tanto en el informe como en el export y filtros.
 */
export function suprimirCeldas(celdas, k = K_SUPRESION) {
    const primaria = celdas.map((c) => c.n < k);
    let suprimidas = primaria.filter(Boolean).length;
    const resultado = celdas.map((c, i) => primaria[i]
        ? { etiqueta: c.etiqueta, n: null, motivo: 'PRIMARIA' }
        : { etiqueta: c.etiqueta, n: c.n, motivo: 'PUBLICADA' });
    if (suprimidas === 1) {
        // Complementaria solo si la candidata (la publicada mas pequena) supera k.
        // Con n == k la celda ya es publicable y no se suprime (ver docs/node/test-map-planning.md).
        let mejor = -1;
        resultado.forEach((c, i) => {
            if (c.n !== null && (mejor === -1 || c.n < (resultado[mejor]?.n ?? Infinity)))
                mejor = i;
        });
        const candidata = mejor >= 0 ? resultado[mejor]?.n ?? null : null;
        if (mejor >= 0 && candidata !== null && candidata > k) {
            const actual = resultado[mejor];
            if (actual)
                resultado[mejor] = { etiqueta: actual.etiqueta, n: null, motivo: 'COMPLEMENTARIA' };
            suprimidas += 1;
        }
    }
    return resultado;
}
//# sourceMappingURL=supresion.js.map