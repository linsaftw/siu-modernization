// D04: entradas no confiables, secretos en salida, sandbox del runner, dependencias.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEvent } from '../schema.mts';
import { scrub, validateTestFile, runTest } from '../runner.mts';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LIMITS } from '../types.mts';

test('D04 evento con clave desconocida o tipo inyectado se rechaza', () => {
  const base = {
    schema: 1, run_id: 'r1', task_id: 't1', attempt_id: 'a1', agent_id: 'g1', seq: 1,
    ts: '2026-12-04T10:00:00Z', event_id: 'e1', type: 'attempt_started',
  };
  assert.equal(validateEvent(base).ok, true);
  assert.equal(validateEvent({ ...base, cmd: 'rm -rf /' }).ok, false);
  assert.equal(validateEvent({ ...base, run_id: '../x' }).ok, false);
  assert.equal(validateEvent({ ...base, agent_id: 't1' }).ok, false, 'task y agente distintos');
  assert.equal(validateEvent({ ...base, cost: -1 }).ok, false);
  assert.equal(validateEvent({ ...base, ts: '2026-12-04 10:00' }).ok, false);
});

test('D04 salida del test: secretos redactados y truncado acotado', () => {
  const s = scrub('ok token=abc123 password: hunter2 fin');
  assert.ok(!s.includes('abc123'));
  assert.ok(!s.includes('hunter2'));
  const big = scrub('x'.repeat(LIMITS.maxOutputBytes + 10));
  assert.ok(big.endsWith('[truncado]'));
});

test('D04 el runner solo ejecuta archivos de test dentro de raices permitidas', () => {
  const dir = mkdtempSync(join(tmpdir(), 'factory-d04-'));
  const other = mkdtempSync(join(tmpdir(), 'factory-d04b-'));
  const f = join(other, 'x.test.mjs');
  writeFileSync(f, 'export {}\n');
  assert.ok(validateTestFile(f, [dir]).some((e) => e.includes('fuera de raices')));
  assert.ok(validateTestFile(join(other, 'x.sh'), [other]).some((e) => e.includes('no es archivo de test')));
});

test('D04 runTest rechaza archivo fuera de raiz sin ejecutar nada', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'factory-d04c-'));
  const other = mkdtempSync(join(tmpdir(), 'factory-d04d-'));
  const f = join(other, 'y.test.mjs');
  writeFileSync(f, 'throw new Error("no deberia ejecutarse")\n');
  await assert.rejects(runTest({ cwd: dir, testFile: f, allowedRoots: [dir] }));
});
