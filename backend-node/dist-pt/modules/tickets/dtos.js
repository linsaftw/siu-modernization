/**
 * Validacion de cuerpos del modulo tickets (equivalente a las anotaciones Jakarta de
 * TicketRequest.java y DecisionRequest.java). Cualquier falla responde 400 SOLICITUD_INVALIDA.
 */
import { AppError } from '../../platform/http/errors.js';
import { TICKET_SOURCE, DECISION, TICKET_STATUS } from './dominio.js';
const TICKET_KEY = /^[A-Za-z0-9._-]{3,64}$/;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
function invalida() {
    return new AppError(400, 'SOLICITUD_INVALIDA', 'Solicitud invalida');
}
function objeto(valor) {
    if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
        throw invalida();
    }
    return valor;
}
function textoObligatorio(valor, maximo) {
    if (typeof valor !== 'string' || valor.trim() === '' || valor.length > maximo) {
        throw invalida();
    }
    return valor;
}
function textoLibre(valor, maximo) {
    if (typeof valor !== 'string' || valor.length > maximo) {
        throw invalida();
    }
    return valor;
}
function enumValor(valor, valores) {
    if (typeof valor !== 'string' || !valores.includes(valor)) {
        throw invalida();
    }
    return valor;
}
export function validarTicket(cuerpo) {
    const o = objeto(cuerpo);
    const ticketKey = textoObligatorio(o['ticketKey'], 64);
    if (!TICKET_KEY.test(ticketKey)) {
        throw invalida();
    }
    return {
        ticketKey,
        source: enumValor(o['source'], TICKET_SOURCE),
        module: textoObligatorio(o['module'], 32),
        title: textoObligatorio(o['title'], 200),
        checkId: textoObligatorio(o['checkId'], 96),
        input: textoLibre(o['input'], 500),
        expected: textoLibre(o['expected'], 500),
    };
}
export function validarDecision(cuerpo) {
    const o = objeto(cuerpo);
    const nota = o['note'];
    return {
        decision: enumValor(o['decision'], DECISION),
        note: nota === undefined || nota === null ? null : textoLibre(nota, 500),
    };
}
export function validarId(valor) {
    if (!UUID.test(valor)) {
        throw invalida();
    }
    return valor;
}
export function validarEstadoEsperado(valor) {
    if (valor === undefined) {
        return undefined;
    }
    return enumValor(valor, TICKET_STATUS);
}
//# sourceMappingURL=dtos.js.map