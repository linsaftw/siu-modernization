/**
 * C06 auditoria de operaciones de conocimiento: registro minimo (quien como hash, que, cuando, tokens, costo).
 * Nunca se guarda el member_id en claro: el actor y el sujeto se seudonimizan con SHA-256 sobre tenant + miembro.
 * La tabla kn_audit (V1310) es append-only; el borrado solo anonimiza hashes a 'ANON'.
 */
import { createHash } from 'node:crypto';
import type { Scope } from '../acl/alcance.js';

export const OPERACIONES_AUDITADAS = [
  'CONSULTA',
  'APORTE_CREAR',
  'APORTE_REVISAR',
  'APORTE_RETRACTAR',
  'BORRADO_SUJETO',
  'FUENTE_REGISTRAR',
  'EDICION_REGISTRAR',
  'MEMBRESIA_REVOCAR',
] as const;
export type OperacionAuditada = (typeof OPERACIONES_AUDITADAS)[number];

export type ResultadoAuditado = 'OK' | 'DENEGADA' | 'ERROR';

/** Valor que reemplaza a un hash de sujeto tras el borrado (sin PII ni seudonimo reversible). */
export const VALOR_ANONIMO = 'ANON';

export interface RegistroAuditoria {
  readonly tenantId: string;
  readonly operation: OperacionAuditada;
  readonly scope?: Scope;
  readonly actorHash: string;
  readonly subjectHash?: string;
  readonly tokens: number;
  readonly costMicros: number;
  readonly outcome: ResultadoAuditado;
}

export interface EntradaAuditoria {
  readonly tenantId: string;
  readonly operation: OperacionAuditada;
  readonly scope?: Scope;
  readonly memberId: string;
  readonly subjectMemberId?: string;
  readonly tokens?: number;
  readonly costMicros?: number;
  readonly outcome: ResultadoAuditado;
}

export interface AlmacenAuditoria {
  registrar(registro: RegistroAuditoria): Promise<void>;
}

/** Seudonimo estable de un miembro dentro de un tenant. No es reversible sin el padron del tenant. */
export function hashSujeto(tenantId: string, memberId: string): string {
  return createHash('sha256').update(`${tenantId}\u0000${memberId}`, 'utf8').digest('hex');
}

function entero(valor: number | undefined, nombre: string): number {
  const v = valor ?? 0;
  if (!Number.isSafeInteger(v) || v < 0) throw new RangeError(`${nombre} debe ser entero >= 0`);
  return v;
}

/** Construye el registro minimo de una operacion. Tokens y costo son enteros (costo en micro-unidades). */
export function construirRegistro(entrada: EntradaAuditoria): RegistroAuditoria {
  if (entrada.tenantId.length === 0 || entrada.memberId.length === 0) throw new RangeError('tenant y miembro requeridos');
  return {
    tenantId: entrada.tenantId,
    operation: entrada.operation,
    ...(entrada.scope !== undefined ? { scope: entrada.scope } : {}),
    actorHash: hashSujeto(entrada.tenantId, entrada.memberId),
    ...(entrada.subjectMemberId !== undefined ? { subjectHash: hashSujeto(entrada.tenantId, entrada.subjectMemberId) } : {}),
    tokens: entero(entrada.tokens, 'tokens'),
    costMicros: entero(entrada.costMicros, 'costMicros'),
    outcome: entrada.outcome,
  };
}

/** Registra una operacion en el almacen. Sin efecto sobre la respuesta del caso de uso. */
export async function registrarOperacion(almacen: AlmacenAuditoria, entrada: EntradaAuditoria): Promise<void> {
  await almacen.registrar(construirRegistro(entrada));
}
