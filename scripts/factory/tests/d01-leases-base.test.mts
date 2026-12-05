// D01 leases y base limpia: exigencias concretas de lease (conflicto, TTL, reintentos, cancelacion) y de base sucia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acquire, cancel, reap, release, renew, newSlot, type Table } from '../leases.mts';
import { dirtyEntries } from '../dag.mts';

const T0 = 1_000_000;
const TTL = 60_000;
const table = (max = 2): Table => ({ A: newSlot('A', max) });

test('D01 lease: un lease activo bloquea a otro agente', () => {
  const a = acquire(table(), 'A', 'agente-1', T0, TTL);
  assert.equal(a.ok, true);
  if (a.ok) assert.equal(acquire(a.table, 'A', 'agente-2', T0 + 1, TTL).ok, false);
});

test('D01 lease: vencido se recupera y vuelve a PENDING con reintento', () => {
  const a = acquire(table(2), 'A', 'agente-1', T0, TTL);
  assert.equal(a.ok, true);
  if (!a.ok) return;
  const r = reap(a.table, T0 + TTL);
  assert.deepEqual(r.expired, ['A']);
  assert.equal(r.table.A?.status, 'PENDING');
  assert.equal(acquire(r.table, 'A', 'agente-2', T0 + TTL, TTL).ok, true);
});

test('D01 lease: reintentos agotados pasan a FAILED y no se vuelven a adquirir', () => {
  const t = table(1);
  const a = acquire(t, 'A', 'agente-1', T0, TTL);
  assert.equal(a.ok, true);
  if (!a.ok) return;
  const r = reap(a.table, T0 + TTL);
  assert.equal(r.table.A?.status, 'FAILED');
  assert.equal(acquire(r.table, 'A', 'agente-2', T0 + TTL, TTL).ok, false);
});

test('D01 lease: renovar o liberar con lease de otro agente falla', () => {
  const a = acquire(table(), 'A', 'agente-1', T0, TTL);
  assert.equal(a.ok, true);
  if (!a.ok) return;
  assert.equal(renew(a.table, 'A', 'agente-2', T0 + 1, TTL).ok, false);
  assert.equal(release(a.table, 'A', 'agente-2', true).ok, false);
});

test('D01 lease: no se renueva un lease ya vencido', () => {
  const a = acquire(table(), 'A', 'agente-1', T0, TTL);
  assert.equal(a.ok, true);
  if (a.ok) assert.equal(renew(a.table, 'A', 'agente-1', T0 + TTL, TTL).ok, false);
});

test('D01 lease: tarea cancelada no admite lease', () => {
  const c = cancel(table(), 'A');
  assert.equal(c.ok, true);
  if (c.ok) assert.equal(acquire(c.table, 'A', 'agente-1', T0, TTL).ok, false);
});

test('D01 base sucia: sin cambios devuelve cero entradas exactas', () => {
  assert.deepEqual(dirtyEntries(''), []);
  assert.deepEqual(dirtyEntries('\n  \n'), []);
});

test('D01 base sucia: cada linea de porcelain es una entrada exacta', () => {
  assert.deepEqual(
    dirtyEntries(' M scripts/factory/dag.mts\n?? scripts/factory/nuevo.mts\n'),
    [' M scripts/factory/dag.mts', '?? scripts/factory/nuevo.mts'],
  );
});
