// D03: la allowlist se aplica en la CLI real (integracion) y el presupuesto bloquea intentos nuevos.
// D05: LICENCIAS.md se genera desde los SBOM y el verificador falla si no coincide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendEvent } from '../ledger.mts';
import { APPROVED_ACTIONS, checkActions } from '../allowlist.mts';
import { checkLicenciasSync, renderLicencias } from '../licenses.mts';
import type { LedgerEvent } from '../types.mts';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, '..', 'cli.mts');
const cli = (args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

test('D03 CLI rechaza en ejecucion una accion fuera de la allowlist, sin efectos', () => {
  const r = cli(['ejecutar-shell']);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /accion no aprobada: ejecutar-shell/);
  assert.equal(r.stdout, '');
});

test('D03 CLI rechaza nombres de accion con inyeccion', () => {
  const r = cli(['plan;rm']);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /mal formado/);
});

test('D03 la allowlist por defecto aprueba los comandos de la CLI y nada mas', () => {
  assert.equal(checkActions(['licencias', 'redgreen'], APPROVED_ACTIONS).ok, true);
  assert.equal(checkActions(['check-base', 'git-push'], APPROVED_ACTIONS).ok, false);
});

const ev = (over: Partial<LedgerEvent>): LedgerEvent => ({
  schema: 1, run_id: 'r1', task_id: 't1', attempt_id: 'a1', agent_id: 'g1', seq: 1,
  ts: '2026-12-04T10:00:00Z', event_id: 'e1', type: 'attempt_started', ...over,
});

test('D03 presupuesto: con costo conocido por encima del limite no se inicia un intento nuevo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'd03-presupuesto-'));
  const ledger = join(dir, 'ledger.jsonl');
  assert.equal(appendEvent(ledger, ev({ seq: 1, event_id: 'e1' }), '0.30').ok, true);
  assert.equal(appendEvent(ledger, ev({ seq: 2, event_id: 'e2', type: 'attempt_finished', outcome: 'ok', cost: '0.50', ts: '2026-12-04T10:00:05Z' }), '0.30').ok, true);
  const nuevo = appendEvent(ledger, ev({ seq: 3, event_id: 'e3', attempt_id: 'a2', task_id: 't2', agent_id: 'g2' }), '0.30');
  assert.equal(nuevo.ok, false);
  if (!nuevo.ok) assert.match(nuevo.errors[0] ?? '', /presupuesto excedido/);
  assert.equal(readFileSync(ledger, 'utf8').trim().split('\n').length, 2, 'el ledger no debe crecer');
  // Sin presupuesto el mismo evento se acepta: la regla es solo de presupuesto.
  assert.equal(appendEvent(ledger, ev({ seq: 3, event_id: 'e3', attempt_id: 'a2', task_id: 't2', agent_id: 'g2' })).ok, true);
});

test('D03 CLI event con --budget bloquea el intento en ejecucion real', () => {
  const dir = mkdtempSync(join(tmpdir(), 'd03-cli-'));
  const ledger = join(dir, 'ledger.jsonl');
  const f1 = join(dir, 'e1.json');
  const f2 = join(dir, 'e2.json');
  const f3 = join(dir, 'e3.json');
  writeFileSync(f1, JSON.stringify(ev({ seq: 1, event_id: 'e1' })));
  writeFileSync(f2, JSON.stringify(ev({ seq: 2, event_id: 'e2', type: 'attempt_finished', outcome: 'ok', cost: '0.50', ts: '2026-12-04T10:00:05Z' })));
  writeFileSync(f3, JSON.stringify(ev({ seq: 3, event_id: 'e3', attempt_id: 'a2', task_id: 't2', agent_id: 'g2' })));
  assert.equal(cli(['event', ledger, f1, '--budget', '0.30']).status, 0);
  assert.equal(cli(['event', ledger, f2, '--budget', '0.30']).status, 0);
  const r = cli(['event', ledger, f3, '--budget', '0.30']);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /presupuesto excedido/);
});

const sbom = [{ project: 'backend-node', components: [
  { name: 'a', version: '1', licenses: [{ license: { id: 'MIT' } }] },
  { name: 'b', version: '1', licenses: [{ license: { id: 'Apache-2.0' } }] },
] }];

test('D05 LICENCIAS.md generado desde SBOM pasa la verificacion', () => {
  assert.deepEqual(checkLicenciasSync(sbom, renderLicencias(sbom)), []);
  assert.match(renderLicencias(sbom), /\| backend-node \| MIT \| 1 \| declarada; validar obligaciones \|/);
});

test('D05 LICENCIAS.md editado a mano (licencia extra) falla la verificacion', () => {
  const alterado = renderLicencias(sbom).replace('| MIT | 1', '| MIT | 9');
  const errs = checkLicenciasSync(sbom, alterado);
  assert.equal(errs.length, 1);
  assert.match(errs[0] ?? '', /no coincide/);
});
