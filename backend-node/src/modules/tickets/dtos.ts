/**
 * Validacion de cuerpos del modulo tickets (equivalente a las anotaciones Jakarta de
 * TicketRequest.java y DecisionRequest.java). Cualquier falla responde 400 SOLICITUD_INVALIDA.
 */
import { AppError } from '../../platform/http/errors.js';
import { TICKET_SOURCE, DECISION, TICKET_STATUS, type Decision, type TicketSource, type TicketStatus } from './dominio.js';
import type { SolicitudTicket } from './servicio.js';

const TICKET_KEY = /^[A-Za-z0-9._-]{3,64}$/;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export interface DecisionSolicitud {
  readonly decision: Decision;
  readonly note: string | null;
}

function invalida(): AppError {
  return new AppError(400, 'SOLICITUD_INVALIDA', 'Solicitud invalida');
}

function objeto(valor: unknown): Record<string, unknown> {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    throw invalida();
  }
  return valor as Record<string, unknown>;
}

function textoObligatorio(valor: unknown, maximo: number): string {
  if (typeof valor !== 'string' || valor.trim() === '' || valor.length > maximo) {
    throw invalida();
  }
  return valor;
}

function textoLibre(valor: unknown, maximo: number): string {
  if (typeof valor !== 'string' || valor.length > maximo) {
    throw invalida();
  }
  return valor;
}

function enumValor<T extends string>(valor: unknown, valores: readonly T[]): T {
  if (typeof valor !== 'string' || !(valores as readonly string[]).includes(valor)) {
    throw invalida();
  }
  return valor as T;
}

export function validarTicket(cuerpo: unknown): SolicitudTicket {
  const o = objeto(cuerpo);
  const ticketKey = textoObligatorio(o['ticketKey'], 64);
  if (!TICKET_KEY.test(ticketKey)) {
    throw invalida();
  }
  return {
    ticketKey,
    source: enumValor<TicketSource>(o['source'], TICKET_SOURCE),
    module: textoObligatorio(o['module'], 32),
    title: textoObligatorio(o['title'], 200),
    checkId: textoObligatorio(o['checkId'], 96),
    input: textoLibre(o['input'], 500),
    expected: textoLibre(o['expected'], 500),
  };
}

export function validarDecision(cuerpo: unknown): DecisionSolicitud {
  const o = objeto(cuerpo);
  const nota = o['note'];
  return {
    decision: enumValor<Decision>(o['decision'], DECISION),
    note: nota === undefined || nota === null ? null : textoLibre(nota, 500),
  };
}

export function validarId(valor: string): string {
  if (!UUID.test(valor)) {
    throw invalida();
  }
  return valor;
}

export function validarEstadoEsperado(valor: unknown): TicketStatus | undefined {
  if (valor === undefined) {
    return undefined;
  }
  return enumValor<TicketStatus>(valor, TICKET_STATUS);
}
