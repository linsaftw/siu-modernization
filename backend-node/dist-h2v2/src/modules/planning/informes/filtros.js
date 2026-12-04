/**
 * Filtros de indicadores con supresion k. La supresion se aplica DESPUES de filtrar, sobre los
 * grupos que quedan: un filtro que deja un grupo con n<k devuelve esa celda suprimida (n null),
 * igual que en el informe y en el export (ver supresion.ts).
 */
import { K_SUPRESION, suprimirCeldas } from './supresion.js';
export function filtrarIndicadores(entrada) {
    const valores = new Set(Object.values(entrada.filtros).filter((v) => v.length > 0));
    const seleccion = valores.size === 0
        ? entrada.grupos
        : entrada.grupos.filter((g) => valores.has(g.etiqueta));
    return suprimirCeldas(seleccion, entrada.k ?? K_SUPRESION);
}
//# sourceMappingURL=filtros.js.map