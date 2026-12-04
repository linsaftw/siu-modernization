// D05: revision independiente, aprobacion ligada a SHA y hash, PR draft sin push.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvalValid, recordReview } from '../review.mts';
import type { ReviewRecord } from '../review.mts';
import { renderPrDraft } from '../prdraft.mts';

const SHA = 'b'.repeat(40);
const SHA2 = 'c'.repeat(40);
const H = 'sha256:' + 'd'.repeat(64);

const rev = (over: Partial<ReviewRecord>): ReviewRecord => ({
  run_id: 'r1', sha: SHA, artifact_hash: H, author_ids: ['g1'], reviewer_id: 'g2',
  decision: 'APPROVE', findings: [], ...over,
});

test('D05 el autor no puede revisar su propia tarea', () => {
  const r = recordReview(rev({ reviewer_id: 'g1' }));
  assert.equal(r.ok, false);
});

test('D05 revision independiente valida solo para el SHA y hash revisados', () => {
  const r = recordReview(rev({}));
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(approvalValid(r.record, SHA, H), true);
  assert.equal(approvalValid(r.record, SHA2, H), false, 'cambio de SHA invalida');
  assert.equal(approvalValid(r.record, SHA, 'sha256:' + 'e'.repeat(64)), false, 'cambio de artefacto invalida');
});

test('D05 PR draft: marca no push/merge, muestra origen sintetico y aprobacion no valida si cambia el SHA', () => {
  const md = renderPrDraft({
    run_id: 'r1', title: 'Fixture', base_sha: SHA, head_sha: SHA2, synthetic: true,
    changed_paths: ['scripts/factory/dag.mts'],
    artifacts: [{ path: 'scripts/factory/dag.mts', sha256: H }],
    verdicts: [{ name: 'D02 red-green', verdict: 'PASS', label: 'synthetic' }],
    review: rev({}), artifact_hash: H,
  });
  assert.match(md, /DRAFT LOCAL/);
  assert.match(md, /No hay push, merge/);
  assert.match(md, /SINTETICO/);
  assert.match(md, /NO VALIDA/);
  assert.match(md, new RegExp(SHA2));
});

test('D05 PR draft con revision aprobada para el SHA final', () => {
  const md = renderPrDraft({
    run_id: 'r1', title: 'Fixture', base_sha: SHA, head_sha: SHA, synthetic: false,
    changed_paths: [], artifacts: [], verdicts: [], review: rev({}), artifact_hash: H,
  });
  assert.match(md, /APROBADA para este SHA y hash/);
});
