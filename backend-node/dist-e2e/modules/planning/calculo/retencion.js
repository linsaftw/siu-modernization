import { createHash } from 'node:crypto';
/**
 * Retencion = continuan / elegibles. Solo cuentan filas con eligible=true.
 * - Sin elegibles: NOT_APPLICABLE (denominador cero, sin ratio).
 * - Algun elegible con continues desconocido: NEEDS_DATA (sin ratio).
 * - Caso contrario: OK con ratio exacto (entero / entero) formateado sin error de punto flotante.
 */
export function calcularRetencion(filas) {
    let elegibles = 0;
    let continuan = 0;
    let noContinuan = 0;
    let desconocidos = 0;
    for (const fila of filas) {
        if (!fila.eligible)
            continue;
        elegibles += 1;
        if (fila.continues === null)
            desconocidos += 1;
        else if (fila.continues)
            continuan += 1;
        else
            noContinuan += 1;
    }
    if (elegibles === 0) {
        return { estado: 'NOT_APPLICABLE', elegibles, continuan, noContinuan, desconocidos, ratio: null, porcentaje: null };
    }
    if (desconocidos > 0) {
        return { estado: 'NEEDS_DATA', elegibles, continuan, noContinuan, desconocidos, ratio: null, porcentaje: null };
    }
    const ratio = Math.round((continuan / elegibles) * 10000) / 10000;
    return {
        estado: 'OK',
        elegibles,
        continuan,
        noContinuan,
        desconocidos,
        ratio,
        porcentaje: formatearPorcentaje(continuan, elegibles),
    };
}
/** Formatea num/den como porcentaje con 2 decimales usando aritmetica entera (sin deriva de coma flotante). */
export function formatearPorcentaje(num, den) {
    if (den <= 0)
        throw new RangeError('denominador debe ser > 0');
    // centesimas de punto redondeadas al entero mas cercano (mitad hacia arriba)
    const centesimas = Math.floor((num * 10000 * 2 + den) / (2 * den));
    const entero = Math.floor(centesimas / 100);
    const decimales = String(centesimas % 100).padStart(2, '0');
    return `${entero},${decimales}%`;
}
/** Hash SHA-256 de la entrada canonica (filas ordenadas por student_id). Reproducible ante reordenamiento. */
export function hashEntrada(filas) {
    const canon = [...filas]
        .sort((a, b) => (a.studentId < b.studentId ? -1 : a.studentId > b.studentId ? 1 : 0))
        .map((f) => `${f.studentId}|${f.eligible ? 1 : 0}|${f.continues === null ? '' : f.continues ? 1 : 0}`)
        .join('\n');
    return createHash('sha256').update(canon, 'utf8').digest('hex');
}
//# sourceMappingURL=retencion.js.map