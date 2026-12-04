// Leases por tarea con TTL, reintentos acotados y cancelacion. Funciones puras sobre un registro serializable.
import { LIMITS } from './types.mts';

export type SlotStatus = 'PENDING' | 'LEASED' | 'DONE' | 'FAILED' | 'CANCELLED';

export interface Lease {
  agent_id: string;
  attempt: number;
  expires_ms: number;
}

export interface Slot {
  task_id: string;
  status: SlotStatus;
  attempts: number;
  max_attempts: number;
  lease: Lease | null;
}

export type Table = Record<string, Slot>;

export type Result = { ok: true; table: Table } | { ok: false; error: string };

export function newSlot(taskId: string, maxAttempts: number): Slot {
  const max = Math.min(Math.max(1, Math.trunc(maxAttempts)), LIMITS.maxAttempts);
  return { task_id: taskId, status: 'PENDING', attempts: 0, max_attempts: max, lease: null };
}

function clampTtl(ttlMs: number): number {
  return Math.min(Math.max(ttlMs, LIMITS.minTtlMs), LIMITS.maxTtlMs);
}

export function acquire(table: Table, taskId: string, agentId: string, nowMs: number, ttlMs: number): Result {
  const s = table[taskId];
  if (!s) return { ok: false, error: `tarea desconocida ${taskId}` };
  if (s.status === 'CANCELLED') return { ok: false, error: `tarea cancelada ${taskId}` };
  if (s.status === 'DONE' || s.status === 'FAILED') return { ok: false, error: `tarea cerrada ${taskId}` };
  if (s.status === 'LEASED' && s.lease !== null && s.lease.expires_ms > nowMs) {
    return { ok: false, error: `lease activo de ${s.lease.agent_id}` };
  }
  if (s.attempts >= s.max_attempts) {
    return { ok: false, error: `reintentos agotados (${s.attempts}/${s.max_attempts})` };
  }
  const next: Slot = {
    ...s,
    status: 'LEASED',
    attempts: s.attempts + 1,
    lease: { agent_id: agentId, attempt: s.attempts + 1, expires_ms: nowMs + clampTtl(ttlMs) },
  };
  return { ok: true, table: { ...table, [taskId]: next } };
}

export function renew(table: Table, taskId: string, agentId: string, nowMs: number, ttlMs: number): Result {
  const s = table[taskId];
  if (!s || s.status !== 'LEASED' || s.lease === null) return { ok: false, error: `sin lease activo ${taskId}` };
  if (s.lease.agent_id !== agentId) return { ok: false, error: 'lease de otro agente' };
  if (s.lease.expires_ms <= nowMs) return { ok: false, error: 'lease vencido; no se renueva' };
  const next: Slot = { ...s, lease: { ...s.lease, expires_ms: nowMs + clampTtl(ttlMs) } };
  return { ok: true, table: { ...table, [taskId]: next } };
}

// Libera el lease: DONE si el intento fue ok; si no, vuelve a PENDING mientras queden reintentos.
export function release(table: Table, taskId: string, agentId: string, ok: boolean): Result {
  const s = table[taskId];
  if (!s || s.status !== 'LEASED' || s.lease === null) return { ok: false, error: `sin lease activo ${taskId}` };
  if (s.lease.agent_id !== agentId) return { ok: false, error: 'lease de otro agente' };
  let status: SlotStatus;
  if (ok) status = 'DONE';
  else status = s.attempts >= s.max_attempts ? 'FAILED' : 'PENDING';
  return { ok: true, table: { ...table, [taskId]: { ...s, status, lease: null } } };
}

// Marca como vencidos los leases caducados; reintentables vuelven a PENDING, el resto a FAILED.
export function reap(table: Table, nowMs: number): { table: Table; expired: string[] } {
  const out: Table = { ...table };
  const expired: string[] = [];
  for (const [id, s] of Object.entries(table)) {
    if (s.status === 'LEASED' && s.lease !== null && s.lease.expires_ms <= nowMs) {
      expired.push(id);
      out[id] = { ...s, status: s.attempts >= s.max_attempts ? 'FAILED' : 'PENDING', lease: null };
    }
  }
  return { table: out, expired };
}

export function cancel(table: Table, taskId: string): Result {
  const s = table[taskId];
  if (!s) return { ok: false, error: `tarea desconocida ${taskId}` };
  if (s.status === 'DONE' || s.status === 'FAILED') return { ok: false, error: `tarea ya cerrada (${s.status})` };
  return { ok: true, table: { ...table, [taskId]: { ...s, status: 'CANCELLED', lease: null } } };
}
