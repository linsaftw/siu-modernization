// Validacion estricta del evento schema v1. Rechaza claves desconocidas y tipos mal formados.
import { EVENT_SCHEMA_VERSION, EVENT_TYPES, OUTCOMES, RUN_STATES } from './types.mts';
import type { LedgerEvent } from './types.mts';

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const SHA_RE = /^[0-9a-f]{40,64}$/;
const HASH_RE = /^sha256:[0-9a-f]{64}$/;
const COST_RE = /^\d{1,12}(\.\d{1,6})?$/;

const KEYS = [
  'schema', 'run_id', 'task_id', 'attempt_id', 'agent_id', 'seq', 'ts', 'event_id', 'type',
  'sha', 'artifact_hash', 'outcome', 'cost', 'state', 'op_key', 'op_hash',
] as const;

export type Validated = { ok: true; event: LedgerEvent } | { ok: false; errors: string[] };

export function validateEvent(raw: unknown): Validated {
  const errors: string[] = [];
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: ['el evento no es un objeto'] };
  }
  const o = raw as Record<string, unknown>;
  for (const k of Object.keys(o)) {
    if (!(KEYS as readonly string[]).includes(k)) errors.push(`clave desconocida: ${k}`);
  }
  if (o['schema'] !== EVENT_SCHEMA_VERSION) errors.push(`schema debe ser ${EVENT_SCHEMA_VERSION}`);
  for (const k of ['run_id', 'task_id', 'attempt_id', 'agent_id', 'event_id'] as const) {
    const v = o[k];
    if (typeof v !== 'string' || !ID_RE.test(v)) errors.push(`${k} invalido`);
  }
  if (typeof o['task_id'] === 'string' && o['task_id'] === o['agent_id']) {
    errors.push('task_id y agent_id deben ser distintos');
  }
  const seq = o['seq'];
  if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1) errors.push('seq debe ser entero >= 1');
  const ts = o['ts'];
  if (typeof ts !== 'string' || !TS_RE.test(ts) || Number.isNaN(Date.parse(ts))) {
    errors.push('ts debe ser ISO 8601 UTC (sufijo Z)');
  }
  const type = o['type'];
  if (typeof type !== 'string' || !(EVENT_TYPES as readonly string[]).includes(type)) {
    errors.push('type desconocido');
  }
  if (o['sha'] !== undefined && (typeof o['sha'] !== 'string' || !SHA_RE.test(o['sha']))) {
    errors.push('sha debe ser hex de 40-64 caracteres');
  }
  if (o['artifact_hash'] !== undefined && (typeof o['artifact_hash'] !== 'string' || !HASH_RE.test(o['artifact_hash']))) {
    errors.push('artifact_hash debe ser sha256:<64 hex>');
  }
  if (o['op_key'] !== undefined && (typeof o['op_key'] !== 'string' || !ID_RE.test(o['op_key']))) {
    errors.push('op_key invalido');
  }
  if (o['op_hash'] !== undefined && (typeof o['op_hash'] !== 'string' || !HASH_RE.test(o['op_hash']))) {
    errors.push('op_hash debe ser sha256:<64 hex>');
  }
  if ((o['op_key'] === undefined) !== (o['op_hash'] === undefined)) {
    errors.push('op_key y op_hash van juntos');
  }
  if (o['outcome'] !== undefined &&(typeof o['outcome'] !== 'string' || !(OUTCOMES as readonly string[]).includes(o['outcome']))) {
    errors.push('outcome invalido');
  }
  if (o['cost'] !== undefined && (typeof o['cost'] !== 'string' || !COST_RE.test(o['cost']))) {
    errors.push('cost debe ser decimal no negativo (string)');
  }
  if (o['state'] !== undefined) {
    if (typeof o['state'] !== 'string' || !(RUN_STATES as readonly string[]).includes(o['state'])) {
      errors.push('state invalido');
    }
    if (type !== 'run_state') errors.push('state solo es valido en run_state');
  }
  if (type === 'run_state' && o['state'] === undefined) errors.push('run_state requiere state');
  if (type === 'attempt_finished' && o['outcome'] === undefined) errors.push('attempt_finished requiere outcome');
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, event: o as unknown as LedgerEvent };
}
