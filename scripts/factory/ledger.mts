// Ledger JSONL append-only. Solo se agrega al final; nunca se reescribe.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { validateEvent } from './schema.mts';
import { RUN_STATES } from './types.mts';
import type { LedgerEvent, RunState } from './types.mts';
import { transition } from './runstate.mts';
import { costOf } from './metrics.mts';

export interface AttemptState {
  run_id: string;
  task_id: string;
  attempt_id: string;
  agent_id: string;
  startTs: string;
  endTs: string | null;
  outcome: string | null;
  cost: string | null;
}

export interface LedgerRead {
  events: LedgerEvent[];
  errors: string[];
}

// Lee y valida linea a linea. Una linea corrupta se reporta con numero de linea y no se descarta en silencio.
export function readLedger(file: string): LedgerRead {
  if (!existsSync(file)) return { events: [], errors: [] };
  const text = readFileSync(file, 'utf8');
  const events: LedgerEvent[] = [];
  const errors: string[] = [];
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (line.trim() === '') return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      errors.push(`linea ${i + 1}: JSON invalido`);
      return;
    }
    const v = validateEvent(parsed);
    if (!v.ok) {
      errors.push(`linea ${i + 1}: ${v.errors.join('; ')}`);
      return;
    }
    events.push(v.event);
  });
  const check = checkLedger(events);
  errors.push(...check.errors);
  return { events, errors };
}

export interface LedgerCheck {
  errors: string[];
  attempts: AttemptState[];
  open: string[]; // attempt_id sin attempt_finished (estado OPEN, no cuenta como cerrado)
  runStates: Record<string, RunState>; // ultimo estado por run_id tras replay
}

// Reglas: event_id unico; seq contiguo 1..N por run_id en orden de archivo (detecta faltantes y duplicados);
// cada attempt_finished tiene attempt_started previo; run_state solo transiciones legales desde CREATED.
export function checkLedger(events: readonly LedgerEvent[]): LedgerCheck {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  const nextSeq = new Map<string, number>();
  const attempts = new Map<string, AttemptState>();
  const runStates: Record<string, RunState> = {};

  events.forEach((e, idx) => {
    const where = `evento ${idx + 1} (${e.event_id})`;
    if (seenIds.has(e.event_id)) errors.push(`${where}: event_id duplicado`);
    seenIds.add(e.event_id);

    const expected = nextSeq.get(e.run_id) ?? 1;
    if (e.seq !== expected) {
      errors.push(`${where}: seq ${e.seq}, se esperaba ${expected} (faltante o duplicado)`);
    }
    nextSeq.set(e.run_id, e.seq + 1);

    if (e.type === 'run_state' && e.state !== undefined) {
      const from: RunState = runStates[e.run_id] ?? 'CREATED';
      const r = transition(from, e.state);
      if (!r.ok) errors.push(`${where}: ${r.error}`);
      runStates[e.run_id] = e.state;
    }

    if (e.type === 'attempt_started') {
      if (attempts.has(e.attempt_id)) {
        errors.push(`${where}: attempt_started repetido para ${e.attempt_id}`);
      } else {
        attempts.set(e.attempt_id, {
          run_id: e.run_id, task_id: e.task_id, attempt_id: e.attempt_id, agent_id: e.agent_id,
          startTs: e.ts, endTs: null, outcome: null, cost: null,
        });
      }
    }
    if (e.type === 'attempt_finished') {
      const a = attempts.get(e.attempt_id);
      if (!a) {
        errors.push(`${where}: attempt_finished sin attempt_started`);
      } else if (a.endTs !== null) {
        errors.push(`${where}: attempt_finished repetido para ${e.attempt_id}`);
      } else {
        a.endTs = e.ts;
        a.outcome = e.outcome ?? null;
        a.cost = e.cost ?? null;
      }
    }
  });

  const open = [...attempts.values()].filter((a) => a.endTs === null).map((a) => a.attempt_id);
  return { errors, attempts: [...attempts.values()], open, runStates };
}

// Agrega un evento tras validarlo contra el ledger existente. Falla sin escribir si rompe las reglas.
// Con presupuesto, un attempt_started nuevo se rechaza si el costo conocido ya supera el limite (D03).
export function appendEvent(
  file: string,
  event: unknown,
  budget: string | null = null,
): { ok: true } | { ok: false; errors: string[] } {
  const v = validateEvent(event);
  if (!v.ok) return { ok: false, errors: v.errors };
  const current = readLedger(file);
  if (current.errors.length > 0) {
    return { ok: false, errors: ['el ledger existente ya tiene errores; no se agrega nada', ...current.errors] };
  }
  if (budget !== null && v.event.type === 'attempt_started') {
    const spent = costOf(checkLedger(current.events).attempts, budget);
    if (spent.exceeded === true) {
      return { ok: false, errors: [`presupuesto excedido (${spent.known_total} > ${budget}): no se inician intentos nuevos`] };
    }
  }
  const trial = checkLedger([...current.events, v.event]);
  if (trial.errors.length > 0) return { ok: false, errors: trial.errors };
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(v.event)}\n`, { encoding: 'utf8', flag: 'a' });
  return { ok: true };
}

export const KNOWN_STATES: readonly string[] = RUN_STATES;
