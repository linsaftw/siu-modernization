// D01: DAG aciclico, paths, symlinks, owners, base limpia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkDag, checkPath, dirtyEntries } from '../dag.mts';
import type { DagSpec } from '../dag.mts';

const SHA = 'a'.repeat(40);
const repo = mkdtempSync(join(tmpdir(), 'factory-d01-'));
mkdirSync(join(repo, 'scripts/factory/dag'), { recursive: true });
writeFileSync(join(repo, 'scripts/factory/dag/x.mts'), '');
symlinkSync('/etc', join(repo, 'scripts/factory/enlace'));
const opts = { repoRoot: repo, whitelist: ['scripts/factory/'] };

function base(): DagSpec {
  return {
    base_sha: SHA,
    owners: { '43': ['scripts/factory/dag/'], '44': ['scripts/factory/runner/'] },
    tasks: [
      { id: 't1', owner: '43', deps: [], paths: ['scripts/factory/dag/x.mts'] },
      { id: 't2', owner: '44', deps: ['t1'], paths: ['scripts/factory/runner/'] },
    ],
  };
}

test('D01 acepta DAG valido y devuelve orden topologico', () => {
  const r = checkDag(base(), opts);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.order, ['t1', 't2']);
});

test('D01 detecta ciclo', () => {
  const s = base();
  s.tasks[0] = { id: 't1', owner: '43', deps: ['t2'], paths: ['scripts/factory/dag/x.mts'] };
  const r = checkDag(s, opts);
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.errors.some((e) => e.includes('ciclo')));
});

test('D01 rechaza dependencia desconocida y auto-dependencia', () => {
  const s = base();
  s.tasks[1] = { id: 't2', owner: '44', deps: ['t9', 't2'], paths: ['scripts/factory/runner/'] };
  const r = checkDag(s, opts);
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.ok(r.errors.some((e) => e.includes('desconocida')));
    assert.ok(r.errors.some((e) => e.includes('sobre si misma')));
  }
});

test('D01 rechaza escapes, absolutos y fuera de whitelist', () => {
  assert.ok(checkPath('/etc/passwd', opts).length > 0);
  assert.ok(checkPath('scripts/factory/../../etc', opts).length > 0);
  assert.ok(checkPath('backend/src/main/java/X.java', opts).length > 0);
  assert.ok(checkPath('scripts\\factory\\x', opts).length > 0);
  assert.deepEqual(checkPath('scripts/factory/dag/x.mts', opts), []);
});

test('D01 rechaza symlink dentro del repo', () => {
  const errs = checkPath('scripts/factory/enlace/passwd', opts);
  assert.ok(errs.some((e) => e.includes('symlink')));
});

test('D01 owners exclusivos: solapamiento sin orden se rechaza', () => {
  const s = base();
  s.tasks[1] = { id: 't2', owner: '43', deps: [], paths: ['scripts/factory/dag/x.mts'] };
  const r = checkDag(s, opts);
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.errors.some((e) => e.includes('solapamiento')));
});

test('D01 path fuera de prefijos del owner se rechaza', () => {
  const s = base();
  s.tasks[0] = { id: 't1', owner: '43', deps: [], paths: ['scripts/factory/runner/a.mts'] };
  const r = checkDag(s, opts);
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.errors.some((e) => e.includes('prefijos del owner')));
});

test('D01 base sucia: cualquier entrada de porcelain cuenta', () => {
  assert.deepEqual(dirtyEntries(''), []);
  assert.deepEqual(dirtyEntries(' M a.ts\n?? b.ts\n'), [' M a.ts', '?? b.ts']);
});
