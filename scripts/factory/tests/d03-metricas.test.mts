// D03: metricas (intervalos semiabiertos, wall vs agent-seconds, costo), ledger (duplicados, faltantes, OPEN),
// estados de run, leases con reintentos acotados y cancelacion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appendEvent, checkLedger, readLedger } from '../ledger.mts';
import type { AttemptState } from '../ledger.mts';
import { computeMetrics, intervalsFromAttempts, peakDistinctAgents, costOf } from '../metrics.mts';
import type { Interval } from '../metrics.mts';
import { transition, isTerminal } from '../runstate.mts';
import { acquire, cancel, newSlot, reap, release, renew } from '../leases.mts';
import type { Table } from '../leases.mts';
import type { LedgerEvent } from '../types.mts';

const iv = (a: string, agent: string, s: number, e: number): Interval => ({
  attempt_id: a, agent_id: agent, startMs: s, endMs: e,
});

test('D03 intervalos semiabiertos: fin en t y inicio en t no solapan', () => {
  const pico = peakDistinctAgents([iv('a1', 'g1', 0, 10), iv('a2', 'g2', 10, 20)]);
  assert.equal(pico, 1);
});

test('D03 pico cuenta agentes distintos activos a la vez', () => {
  const pico = peakDistinctAgents([
    iv('a1', 'g1', 0, 100),
    iv('a2', 'g2', 10, 50),
    iv('a3', 'g1', 20, 30), // mismo agente, no suma distinto
    iv('a4', 'g3', 60, 70),
  ]);
  assert.equal(pico, 2);
});

test('D03 wall time no es suma de agent-seconds', () => {
  const attempts: AttemptState[] = [
    { run_id: 'r', task_id: 't1', attempt_id: 'a1', agent_id: 'g1', startTs: '2026-12-04T10:00:00Z', endTs: '2026-12-04T10:00:10Z', outcome: 'ok', cost: null },
    { run_id: 'r', task_id: 't2', attempt_id: 'a2', agent_id: 'g2', startTs: '2026-12-04T10:00:00Z', endTs: '2026-12-04T10:00:10Z', outcome: 'ok', cost: null },
  ];
  const { metrics } = computeMetrics([], attempts, null);
  assert.equal(metrics.wall_seconds, 10);
  assert.equal(metrics.agent_seconds, 20);
  assert.equal(metrics.peak_distinct_agents, 2);
});

test('D03 duracion no positiva se reporta como invalida', () => {
  const r = intervalsFromAttempts([
    { run_id: 'r', task_id: 't1', attempt_id: 'a1', agent_id: 'g1', startTs: '2026-12-04T10:00:00Z', endTs: '2026-12-04T10:00:00Z', outcome: 'ok', cost: null },
  ]);
  assert.equal(r.closed.length, 0);
  assert.equal(r.invalid.length, 1);
});

test('D03 costo: unknown si falta, partial si hay mezcla, known si todo esta', () => {
  const mk = (id: string, cost: string | null): AttemptState => ({
    run_id: 'r', task_id: 't' + id, attempt_id: id, agent_id: 'g' + id,
    startTs: '2026-12-04T10:00:00Z', endTs: '2026-12-04T10:00:01Z', outcome: 'ok', cost,
  });
  assert.equal(costOf([mk('a', null)], null).status, 'unknown');
  assert.equal(costOf([mk('a', '0.10'), mk('b', null)], null).status, 'partial');
  const todo = costOf([mk('a', '0.10'), mk('b', '0.200001')], '0.30');
  assert.equal(todo.status, 'known');
  assert.equal(todo.known_total, '0.300001');
  assert.equal(todo.exceeded, true);
});

test('D03 intento OPEN no entra en pico ni en wall', () => {
  const { metrics } = computeMetrics([], [
    { run_id: 'r', task_id: 't1', attempt_id: 'a1', agent_id: 'g1', startTs: '2026-12-04T10:00:00Z', endTs: null, outcome: null, cost: null },
  ], null);
  assert.equal(metrics.attempts_open, 1);
  assert.equal(metrics.attempts_closed, 0);
  assert.equal(metrics.wall_seconds, 0);
});

const ev = (over: Partial<LedgerEvent>): LedgerEvent => ({
  schema: 1, run_id: 'r1', task_id: 't1', attempt_id: 'a1', agent_id: 'g1', seq: 1,
  ts: '2026-12-04T10:00:00Z', event_id: 'e1', type: 'attempt_started', ...over,
});

test('D03 ledger: event_id duplicado, seq faltante y finished sin start se detectan', () => {
  const events: LedgerEvent[] = [
    ev({ seq: 1, event_id: 'e1' }),
    ev({ seq: 2, event_id: 'e1', type: 'attempt_finished', outcome: 'ok', ts: '2026-12-04T10:00:05Z' }),
    ev({ seq: 4, event_id: 'e4', attempt_id: 'a9', type: 'attempt_finished', outcome: 'ok' }),
  ];
  const c = checkLedger(events);
  assert.ok(c.errors.some((e) => e.includes('duplicado')));
  assert.ok(c.errors.some((e) => e.includes('faltante o duplicado')));
  assert.ok(c.errors.some((e) => e.includes('sin attempt_started')));
});

test('D03 ledger: append-only rechaza evento que rompe seq y no escribe', () => {
  const dir = mkdtempSync(join(tmpdir(), 'factory-d03-'));
  const file = join(dir, 'ledger.jsonl');
  const ok = appendEvent(file, ev({ seq: 1, event_id: 'e1' }));
  assert.equal(ok.ok, true);
  const bad = appendEvent(file, ev({ seq: 5, event_id: 'e2' }));
  assert.equal(bad.ok, false);
  const read = readLedger(file);
  assert.equal(read.events.length, 1);
  assert.deepEqual(read.errors, []);
});

test('D03 run_state: solo transiciones legales, terminales no salen', () => {
  assert.equal(transition('CREATED', 'PLANNED').ok, true);
  assert.equal(transition('CREATED', 'CLOSED').ok, false);
  assert.equal(transition('REVIEW_READY', 'RUNNING').ok, true, 'rework permitido');
  assert.equal(isTerminal('CLOSED'), true);
  assert.equal(transition('CLOSED', 'RUNNING').ok, false);
});

test('D03 leases: TTL, reintentos acotados, vencimiento y cancelacion', () => {
  let t: Table = { t1: newSlot('t1', 2) };
  const a1 = acquire(t, 't1', 'g1', 0, 1000);
  assert.equal(a1.ok, true);
  if (!a1.ok) return;
  t = a1.table;
  assert.equal(acquire(t, 't1', 'g2', 500, 1000).ok, false, 'lease activo bloquea');
  const rr = reap(t, 2000);
  assert.deepEqual(rr.expired, ['t1']);
  t = rr.table;
  assert.equal(t['t1']?.status, 'PENDING');
  const a2 = acquire(t, 't1', 'g2', 2000, 1000);
  assert.equal(a2.ok, true);
  if (!a2.ok) return;
  t = reap(a2.table, 5000).table;
  assert.equal(t['t1']?.status, 'FAILED', 'agotados max_attempts=2');
  assert.equal(acquire(t, 't1', 'g3', 5000, 1000).ok, false);
});

test('D03 leases: renovar solo el dueño y cancelar impide nuevos leases', () => {
  const a = acquire({ t1: newSlot('t1', 3) }, 't1', 'g1', 0, 60_000);
  assert.equal(a.ok, true);
  if (!a.ok) return;
  assert.equal(renew(a.table, 't1', 'otro', 1, 1000).ok, false);
  assert.equal(renew(a.table, 't1', 'g1', 1, 1000).ok, true);
  const c = cancel(a.table, 't1');
  assert.equal(c.ok, true);
  if (!c.ok) return;
  assert.equal(acquire(c.table, 't1', 'g2', 0, 1000).ok, false);
  const r = release(a.table, 't1', 'g1', true);
  assert.equal(r.ok && r.table['t1']?.status, 'DONE');
});
