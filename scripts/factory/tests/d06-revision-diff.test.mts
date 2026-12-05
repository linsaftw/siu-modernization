// D06 revision de diff: el cierre exige revision del diff exacto; un diff que quita aserciones no cierra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artifactHash, assertionDelta, closeRun } from '../diffreview.mts';
import type { ReviewRecord } from '../review.mts';

const SHA = 'e'.repeat(40);
const DIFF = '--- a/x.test.mts\n+++ b/x.test.mts\n@@\n-  assert.equal(a, 1);\n+  assert.equal(a, 2);\n';
const review = (over: Partial<ReviewRecord> = {}): ReviewRecord => ({
  run_id: 'r1', sha: SHA, artifact_hash: artifactHash(DIFF), author_ids: ['agente-a'],
  reviewer_id: 'agente-r', decision: 'APPROVE', findings: [], ...over,
});

test('D06 diff: cierre con revision del diff exacto y APPROVED', () => {
  const r = closeRun({ state: 'APPROVED', review: review(), sha: SHA, diff: DIFF });
  // Cambia una asercion por otra: eliminadas 1, agregadas 1, delta 0: permitido.
  assert.equal(r.ok, true);
});

test('D06 diff: sin revision no hay cierre', () => {
  const r = closeRun({ state: 'APPROVED', review: null, sha: SHA, diff: DIFF });
  assert.equal(r.ok, false);
});

test('D06 diff: si el diff cambia despues de la revision, no cierra', () => {
  const r = closeRun({ state: 'APPROVED', review: review(), sha: SHA, diff: DIFF + '+ otra linea\n' });
  assert.equal(r.ok, false);
});

test('D06 diff: revision de autor o de otro SHA no cierra', () => {
  assert.equal(closeRun({ state: 'APPROVED', review: review({ reviewer_id: 'agente-a' }), sha: SHA, diff: DIFF }).ok, false);
  assert.equal(closeRun({ state: 'APPROVED', review: review(), sha: 'f'.repeat(40), diff: DIFF }).ok, false);
});

test('D06 diff: diff que elimina aserciones sin reemplazo no cierra aunque este aprobado', () => {
  const weak = '-  expect(x).toBe(1);\n-  assert.ok(y);\n';
  const r = closeRun({ state: 'APPROVED', review: review({ artifact_hash: artifactHash(weak) }), sha: SHA, diff: weak });
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.errors.some((e) => e.includes('elimina 2 aserciones')));
});

test('D06 diff: estado distinto de APPROVED no cierra', () => {
  assert.equal(closeRun({ state: 'REVIEW_READY', review: review(), sha: SHA, diff: DIFF }).ok, false);
});

test('D06 diff: diff vacio no cierra', () => {
  assert.equal(closeRun({ state: 'APPROVED', review: review({ artifact_hash: artifactHash('') }), sha: SHA, diff: '' }).ok, false);
});

test('D06 diff: assertionDelta ignora cabeceras y cuenta netas', () => {
  assert.equal(assertionDelta('--- a\n+++ b\n-assert.ok(1)\n+assert.ok(2)\n'), 0);
  assert.equal(assertionDelta('-expect(1)\n-expect(2)\n+expect(3)\n'), 1);
});
