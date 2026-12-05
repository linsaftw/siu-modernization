// Operaciones idempotentes sobre el ledger JSONL (D04).
// - Misma clave + mismo payload: devuelve los eventos ya escritos, no escribe nada (replayed = true).
// - Misma clave + payload distinto: rechazo, no escribe nada.
// - Un lote (operacion) se escribe en una sola llamada de append: si el proceso aborta antes, no queda nada.
// - recoverTornTail descarta solo una cola sin salto de linea (corte de escritura), nunca lineas confirmadas.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, truncateSync } from 'node:fs';
import { dirname } from 'node:path';
import { checkLedger, readLedger } from './ledger.mts';
import { validateEvent } from './schema.mts';
import type { LedgerEvent } from './types.mts';

const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

// JSON con claves ordenadas y sin undefined: el mismo payload logico siempre produce el mismo hash.
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map((x) => canonicalJson(x)).join(',')}]`;
  const o = v as Record<string, unknown>;
  const parts = Object.keys(o)
    .sort()
    .filter((k) => o[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`);
  return `{${parts.join(',')}}`;
}

export function payloadHash(payload: unknown): string {
  return `sha256:${createHash('sha256').update(canonicalJson(payload), 'utf8').digest('hex')}`;
}

export type EventoSinClave = Omit<LedgerEvent, 'op_key' | 'op_hash'>;

export interface Operacion {
  key: string;
  payload: unknown;
  events: EventoSinClave[];
}

export type ResultadoOperacion =
  | { ok: true; replayed: boolean; events: LedgerEvent[] }
  | { ok: false; errors: string[] };

export function commitOperation(file: string, op: Operacion): ResultadoOperacion {
  if (!KEY_RE.test(op.key)) return { ok: false, errors: ['clave de operacion invalida'] };
  if (op.events.length === 0) return { ok: false, errors: ['operacion sin eventos'] };
  const hash = payloadHash(op.payload);

  const current = readLedger(file);
  if (current.errors.length > 0) {
    return { ok: false, errors: ['el ledger existente ya tiene errores; no se agrega nada', ...current.errors] };
  }

  const previos = current.events.filter((e) => e.op_key === op.key);
  if (previos.length > 0) {
    if (previos.every((e) => e.op_hash === hash)) return { ok: true, replayed: true, events: previos };
    return { ok: false, errors: [`clave ${op.key} ya usada con payload distinto`] };
  }

  const lote: LedgerEvent[] = [];
  for (const [i, raw] of op.events.entries()) {
    const v = validateEvent({ ...raw, op_key: op.key, op_hash: hash });
    if (!v.ok) return { ok: false, errors: v.errors.map((e) => `evento ${i + 1}: ${e}`) };
    lote.push(v.event);
  }

  const trial = checkLedger([...current.events, ...lote]);
  if (trial.errors.length > 0) return { ok: false, errors: trial.errors };

  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, lote.map((e) => `${JSON.stringify(e)}\n`).join(''), { encoding: 'utf8', flag: 'a' });
  return { ok: true, replayed: false, events: lote };
}

// Un corte durante appendFileSync puede dejar bytes sin salto de linea al final. Esos bytes nunca se confirmaron:
// se truncan hasta el ultimo '\n'. Devuelve cuantos bytes se descartaron.
export function recoverTornTail(file: string): { truncated: number } {
  if (!existsSync(file)) return { truncated: 0 };
  const buf = readFileSync(file);
  if (buf.length === 0 || buf[buf.length - 1] === 0x0a) return { truncated: 0 };
  const cut = buf.lastIndexOf(0x0a) + 1;
  truncateSync(file, cut);
  return { truncated: buf.length - cut };
}
