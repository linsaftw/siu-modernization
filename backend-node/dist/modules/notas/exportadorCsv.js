/**
 * CSV de acta (port de ExportadorCsv.java). Con coma decimal el separador de columnas es ';'.
 * Celdas que empiezan con = + - @ tab o CR se prefijan con apostrofe (T-06: inyeccion de formulas).
 * Cada linea termina en CRLF, como el baseline.
 */
const PREFIJOS_FORMULA = '=+-@\t\r';
export function escaparFormula(valor) {
    if (valor.length > 0 && PREFIJOS_FORMULA.includes(valor.charAt(0))) {
        return `'${valor}`;
    }
    return valor;
}
export function celda(valor, separador) {
    const segura = escaparFormula(valor ?? '');
    const requiereComillas = segura.includes(separador) || segura.includes('"')
        || segura.includes('\n') || segura.includes('\r');
    if (!requiereComillas) {
        return segura;
    }
    return `"${segura.replaceAll('"', '""')}"`;
}
export function linea(celdas, separador) {
    return celdas.map((c) => celda(c, separador)).join(separador);
}
export function generarCsv(encabezado, filas, decimalComa) {
    const separador = decimalComa ? ';' : ',';
    let salida = `${linea(encabezado, separador)}\r\n`;
    for (const fila of filas) {
        salida += `${linea(fila, separador)}\r\n`;
    }
    return salida;
}
//# sourceMappingURL=exportadorCsv.js.map