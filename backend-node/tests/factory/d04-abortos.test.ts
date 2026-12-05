// D04: abortos y reintentos idempotentes. Cubre leases de scripts/factory (funciones puras, sin DB).
// Idempotencia por clave y aborto a mitad de run: scripts/factory/operations.mts (ver docs/factory/README.md).
import { mkdtempSync } from 'node:fs';
import { appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { acquire, cancel, newSlot, release, type Table } from '../../../scripts/factory/leases.mts';
import { checkLedger, readLedger } from '../../../scripts/factory/ledger.mts';
import { validateEvent } from '../../../scripts/factory/schema.mts';
import { commitOperation, recoverTornTail, type EventoSinClave } from '../../../scripts/factory/operations.mts';
import type { LedgerEvent } from '../../../scripts/factory/types.mts';

const AHORA = 1_000_000;
const TTL = 60_000;

function tablaCon(taskId: string, maxAttempts: number): Table {
  return { [taskId]: newSlot(taskId, maxAttempts) };
}

describe('D04 abortos y reintentos idempotentes', () => {
  it('reintentos acotados: tras agotar max_attempts la tarea queda FAILED y no se reabre', () => {
    let t = tablaCon('T1', 2);
    const a1 = acquire(t, 'T1', 'agente-a', AHORA, TTL);
    expect(a1.ok).toBe(true);
    if (!a1.ok) return;
    const r1 = release(a1.table, 'T1', 'agente-a', false);
    expect(r1.ok && r1.table.T1?.status).toBe('PENDING');
    if (!r1.ok) return;
    const a2 = acquire(r1.table, 'T1', 'agente-b', AHORA, TTL);
    expect(a2.ok).toBe(true);
    if (!a2.ok) return;
    const r2 = release(a2.table, 'T1', 'agente-b', false);
    expect(r2.ok && r2.table.T1?.status).toBe('FAILED');
    if (!r2.ok) return;
    t = r2.table;
    const a3 = acquire(t, 'T1', 'agente-c', AHORA, TTL);
    expect(a3.ok).toBe(false);
    expect(t.T1?.attempts).toBe(2);
  });

  it('aborto (cancelacion) deja la tarea CANCELLED sin lease y no admite nuevo intento', () => {
    const t = tablaCon('T2', 3);
    const a = acquire(t, 'T2', 'agente-a', AHORA, TTL);
    if (!a.ok) throw new Error('acquire deberia aceptar');
    const c = cancel(a.table, 'T2');
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.table.T2?.status).toBe('CANCELLED');
    expect(c.table.T2?.lease).toBeNull();
    const retry = acquire(c.table, 'T2', 'agente-b', AHORA, TTL);
    expect(retry.ok).toBe(false);
    expect(c.table.T2?.attempts).toBe(1);
  });

  it('reintento sobre tarea DONE no duplica efecto: no se vuelve a adquirir ni a contar', () => {
    const t = tablaCon('T3', 3);
    const a = acquire(t, 'T3', 'agente-a', AHORA, TTL);
    if (!a.ok) throw new Error('acquire deberia aceptar');
    const d = release(a.table, 'T3', 'agente-a', true);
    if (!d.ok) throw new Error('release deberia aceptar');
    expect(d.table.T3?.status).toBe('DONE');
    const again = acquire(d.table, 'T3', 'agente-a', AHORA, TTL);
    expect(again.ok).toBe(false);
    expect(d.table.T3?.attempts).toBe(1);
  });

  it('lease activo de otro agente impide un segundo intento concurrente', () => {
    const a = acquire(tablaCon('T4', 3), 'T4', 'agente-a', AHORA, TTL);
    if (!a.ok) throw new Error('acquire deberia aceptar');
    const b = acquire(a.table, 'T4', 'agente-b', AHORA, TTL);
    expect(b.ok).toBe(false);
  });

  it('idempotencia por clave: misma clave + mismo payload no duplica el ledger; payload distinto se rechaza', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'factory-d04-')), 'ledger.jsonl');
    const payload = { task: 'T1', intento: 1 };
    const eventos = [evento(1, 'attempt_started', { attempt_id: 'att-1' })];
    const primera = commitOperation(file, { key: 'op-1', payload, events: eventos });
    expect(primera.ok && primera.replayed).toBe(false);
    const repetida = commitOperation(file, { key: 'op-1', payload: { intento: 1, task: 'T1' }, events: eventos });
    expect(repetida.ok && repetida.replayed).toBe(true);
    expect(readLedger(file).events).toHaveLength(1);
    const distinta = commitOperation(file, { key: 'op-1', payload: { task: 'T2' }, events: eventos });
    expect(distinta.ok).toBe(false);
    expect(readLedger(file).events).toHaveLength(1);
    expect(readLedger(file).errors).toEqual([]);
  });

  it('op_key y op_hash van juntos o ninguno: un solo campo se rechaza', () => {
    const base = evento(1, 'attempt_started', { attempt_id: 'att-1' });
    expect(validateEvent({ ...base, op_key: 'op-1' }).ok).toBe(false);
    expect(validateEvent({ ...base, op_hash: `sha256:${'a'.repeat(64)}` }).ok).toBe(false);
    expect(validateEvent({ ...base, op_key: 'op-1', op_hash: `sha256:${'a'.repeat(64)}` }).ok).toBe(true);
    expect(validateEvent(base).ok).toBe(true);
  });

  it('aborto a mitad de run deja ledger.jsonl consistente: sin eventos parciales ni attempts OPEN', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'factory-d04-')), 'ledger.jsonl');
    const r1 = commitOperation(file, { key: 'run-planned', payload: {}, events: [evento(1, 'run_state', { state: 'PLANNED' })] });
    expect(r1.ok).toBe(true);
    const r2 = commitOperation(file, { key: 'run-running', payload: {}, events: [evento(2, 'run_state', { state: 'RUNNING' })] });
    expect(r2.ok).toBe(true);
    // Intento 1 completo: start + finish en un solo lote.
    const att1 = commitOperation(file, {
      key: 'att-1',
      payload: { task: 'T1', attempt: 1 },
      events: [
        evento(3, 'attempt_started', { attempt_id: 'att-1' }),
        evento(4, 'attempt_finished', { attempt_id: 'att-1', outcome: 'ok' }),
      ],
    });
    expect(att1.ok).toBe(true);
    // Intento 2: el proceso muere a mitad de escritura (fragmento sin salto de linea).
    appendFileSync(file, '{"schema":1,"run_id":"run-1","task_id":"T1","attempt_id":"att-2","seq":5,"ty', 'utf8');

    expect(recoverTornTail(file).truncated).toBeGreaterThan(0);
    const leido = readLedger(file);
    expect(leido.errors).toEqual([]);
    expect(leido.events.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
    expect(checkLedger(leido.events).open).toEqual([]);

    // Reanudacion: el intento 2 se reescribe completo con la misma clave y el mismo payload.
    const retry = commitOperation(file, {
      key: 'att-2',
      payload: { task: 'T1', attempt: 2 },
      events: [
        evento(5, 'attempt_started', { attempt_id: 'att-2' }),
        evento(6, 'attempt_finished', { attempt_id: 'att-2', outcome: 'cancelled' }),
        evento(7, 'run_state', { state: 'CANCELLED' }),
      ],
    });
    expect(retry.ok).toBe(true);
    const final = readLedger(file);
    expect(final.errors).toEqual([]);
    expect(final.events).toHaveLength(7);
    expect(final.events.at(-1)?.state).toBe('CANCELLED');
  });
});

function evento(seq: number, type: LedgerEvent['type'], extra: Partial<LedgerEvent> = {}): EventoSinClave {
  const base = {
    schema: 1 as const,
    run_id: 'run-1',
    task_id: 'T1',
    attempt_id: 'att-0',
    agent_id: 'agente-a',
    seq,
    ts: '2026-12-04T10:00:00Z',
    event_id: `ev-${seq}`,
    type,
  };
  return { ...base, ...extra } as EventoSinClave;
}
