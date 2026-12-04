/**
 * Montos como texto decimal exacto (nunca number de punto flotante). Escala 2, como NUMERIC(14,2) en Java.
 */
const RE_MONTO_DB = /^-?\d+(\.\d{1,2})?$/;
/** Convierte un monto decimal de hasta 2 decimales a centavos enteros (bigint exacto). */
export function aCentavosBig(monto) {
    if (!RE_MONTO_DB.test(monto)) {
        throw new RangeError('monto decimal invalido');
    }
    const negativo = monto.startsWith('-');
    const sinSigno = negativo ? monto.slice(1) : monto;
    const [entera = '0', fraccion = ''] = sinSigno.split('.');
    const centavos = BigInt(entera) * 100n + BigInt(fraccion.padEnd(2, '0'));
    return negativo ? -centavos : centavos;
}
/** Centavos como number para JSON (long de Java). Fuera del rango seguro, falla en vez de redondear. */
export function aCentavos(monto) {
    const c = aCentavosBig(monto);
    if (c > BigInt(Number.MAX_SAFE_INTEGER) || c < -BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new RangeError('monto fuera del rango seguro');
    }
    return Number(c);
}
/** Escala 2 exacta: "120.5" -> "120.50", "45" -> "45.00". Exige a lo sumo 2 decimales. */
export function aDosDecimales(monto) {
    const [entera = '0', fraccion = ''] = monto.split('.');
    if (fraccion.length > 2) {
        throw new RangeError('mas de 2 decimales');
    }
    return `${entera}.${fraccion.padEnd(2, '0')}`;
}
/** Numero JSON crudo para un monto decimal (como BigDecimal de Jackson). Valida antes de embebirlo. */
export function numeroJsonCrudo(texto) {
    if (!/^-?\d+(\.\d+)?$/.test(texto)) {
        throw new RangeError('numero decimal invalido');
    }
    return texto;
}
//# sourceMappingURL=dinero.js.map