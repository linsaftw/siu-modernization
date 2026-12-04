/**
 * Evento entrante del proveedor sandbox ya autenticado por firma (port de EventoWebhook.java).
 * Monto como texto decimal exacto: nunca float. Devuelve null si es valido o el motivo del rechazo.
 */
export const PAGO_EXITOSO = 'payment.succeeded';
export const PAGO_FALLIDO = 'payment.failed';
const TIPOS = new Set([PAGO_EXITOSO, PAGO_FALLIDO]);
const RE_EVENT_ID = /^[A-Za-z0-9._:-]{8,64}$/;
const RE_REFERENCIA = /^PAG-[A-Z0-9]{8,32}$/;
const RE_MONEDA = /^[A-Z]{3}$/;
const RE_MONTO = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/;
export function errorDeValidacionEvento(evento) {
    const { eventId, tipo, referencia, monto, moneda } = evento;
    if (typeof eventId !== 'string' || !RE_EVENT_ID.test(eventId)) {
        return 'event_id invalido';
    }
    if (typeof tipo !== 'string' || !TIPOS.has(tipo)) {
        return 'tipo de evento no soportado';
    }
    if (typeof referencia !== 'string' || !RE_REFERENCIA.test(referencia)) {
        return 'referencia invalida';
    }
    if (typeof monto !== 'string' || !RE_MONTO.test(monto) || Number(monto) <= 0) {
        return 'monto invalido';
    }
    if (typeof moneda !== 'string' || !RE_MONEDA.test(moneda)) {
        return 'moneda invalida';
    }
    return null;
}
/** Parsea el cuerpo crudo como objeto JSON. Devuelve null si no es un objeto JSON. */
export function parsearEvento(cuerpo) {
    try {
        const valor = JSON.parse(cuerpo.toString('utf8'));
        if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
            return null;
        }
        return valor;
    }
    catch {
        return null;
    }
}
//# sourceMappingURL=evento.js.map