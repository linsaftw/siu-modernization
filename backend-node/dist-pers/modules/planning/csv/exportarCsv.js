const PREFIJOS_PELIGROSOS = /^[=+\-@\t\r]/;
/**
 * Neutraliza una celda contra CSV injection: antepone apostrofo a los valores que
 * empiezan por = + - @ TAB CR. Un CR suelto se reemplaza por espacio (no es salto de linea CSV valido).
 * No aplica comillas de serializacion: eso lo hace `entrecomillar` en `exportarCsv`.
 */
export function escaparCelda(valor) {
    if (valor === null)
        return '';
    let texto = String(valor);
    if (PREFIJOS_PELIGROSOS.test(texto))
        texto = `'${texto}`;
    return texto.replace(/\r(?!\n)/g, ' ');
}
/** Encierra entre comillas si hay separador, comilla o salto de linea (RFC 4180). */
function entrecomillar(texto) {
    if (/[",\n]/.test(texto))
        return `"${texto.replace(/"/g, '""')}"`;
    return texto;
}
/** Serializa filas a CSV con cabecera y fin de linea LF. */
export function exportarCsv(cabecera, filas) {
    const celda = (v) => entrecomillar(escaparCelda(v));
    const lineas = [cabecera.map(celda).join(',')];
    for (const fila of filas)
        lineas.push(fila.map(celda).join(','));
    return `${lineas.join('\n')}\n`;
}
//# sourceMappingURL=exportarCsv.js.map