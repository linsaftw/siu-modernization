// Tipos y constantes compartidos de la fabrica (pilar D). Sin dependencias externas.
// Los modulos usan .mts: Node ejecuta TypeScript con type stripping, sin compilar.

export const EVENT_SCHEMA_VERSION = 1 as const;

export const EVENT_TYPES = [
  'run_state',
  'attempt_started',
  'attempt_finished',
  'artifact_recorded',
  'lease_acquired',
  'lease_released',
  'cancel_requested',
  'retry_scheduled',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const OUTCOMES = ['ok', 'fail', 'timeout', 'cancelled', 'blocked'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const RUN_STATES = [
  'CREATED',
  'PLANNED',
  'RUNNING',
  'INTEGRATING',
  'VERIFYING',
  'REVIEW_READY',
  'APPROVED',
  'CLOSED',
  'FAILED',
  'BLOCKED',
  'CANCELLED',
] as const;
export type RunState = (typeof RUN_STATES)[number];

// Evento del ledger JSONL, schema v1. Campos opcionales solo cuando el tipo los exige.
export interface LedgerEvent {
  schema: typeof EVENT_SCHEMA_VERSION;
  run_id: string;
  task_id: string;
  attempt_id: string;
  agent_id: string;
  seq: number;
  ts: string; // ISO 8601 UTC con sufijo Z
  event_id: string;
  type: EventType;
  sha?: string; // 40-64 hex (commit)
  artifact_hash?: string; // sha256:<64 hex>
  outcome?: Outcome;
  cost?: string; // decimal no negativo en USD con hasta 6 decimales; ausente = unknown
  state?: RunState; // solo en run_state
  op_key?: string; // clave de idempotencia de la operacion que escribio el evento (operations.mts)
  op_hash?: string; // sha256:<64 hex> del payload canonico de la operacion
}

export const LIMITS = {
  maxTasks: 200,
  maxAttempts: 5,
  minTtlMs: 1_000,
  maxTtlMs: 3_600_000,
  maxOutputBytes: 65_536,
  defaultTimeoutMs: 120_000,
  maxTimeoutMs: 900_000,
} as const;
