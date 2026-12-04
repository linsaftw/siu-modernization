const PELIGROSOS = '=+-@\t\r';
export function celdaTexto(valor) {
    const neutralizado = valor.length === 0 || !PELIGROSOS.includes(valor.charAt(0)) ? valor : `'${valor}`;
    return escapar(neutralizado);
}
function celdaValor(valor) {
    if (valor === null) {
        return '';
    }
    return escapar(String(valor));
}
function escapar(texto) {
    if (/[",\r\n]/.test(texto)) {
        return `"${texto.replace(/"/g, '""')}"`;
    }
    return texto;
}
export function generarCsv(dimensiones, metricas, filas) {
    const lineas = [[...dimensiones, ...metricas, 'suprimido'].map(escapar).join(',')];
    for (const fila of filas) {
        const celdas = [];
        for (const dim of dimensiones) {
            celdas.push(celdaTexto(fila.dimensiones[dim] ?? ''));
        }
        for (const metrica of metricas) {
            celdas.push(celdaValor(fila.metricas[metrica] ?? null));
        }
        celdas.push(celdaValor(fila.suprimido));
        lineas.push(celdas.join(','));
    }
    return lineas.map((l) => `${l}\r\n`).join('');
}
//# sourceMappingURL=csv.js.map