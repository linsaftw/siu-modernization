// D06 aprobacion humana: un run no llega a CLOSED sin revision independiente aprobada para el SHA y hash revisados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transition } from '../runstate.mts';
import { recordReview, approvalValid } from '../review.mts';

const SHA = 'b'.repeat(40);
const HASH = 'sha256:' + 'd'.repeat(64);
const base = { run_id: 'r1', sha: SHA, artifact_hash: HASH, author_ids: ['agente-a'], reviewer_id: 'agente-r', decision: 'APPROVE' as const, findings: [] };

test('D06 aprobacion: REVIEW_READY no puede saltar a CLOSED sin APPROVED', () => {
  const r = transition('REVIEW_READY', 'CLOSED');
  assert.equal(r.ok, false);
});

test('D06 aprobacion: cierre solo tras APPROVED con revision valida del mismo SHA y hash', () => {
  const rev = recordReview(base);
  assert.equal(rev.ok, true);
  assert.equal(approvalValid(base, SHA, HASH), true);
  assert.equal(transition('REVIEW_READY', 'APPROVED').ok, true);
  assert.equal(transition('APPROVED', 'CLOSED').ok, true);
});

test('D06 aprobacion: autor no puede aprobar su propio cambio, no hay cierre', () => {
  const propia = recordReview({ ...base, reviewer_id: 'agente-a' });
  assert.equal(propia.ok, false);
  assert.equal(approvalValid({ ...base, reviewer_id: 'agente-a' }, SHA, HASH), false);
});

test('D06 aprobacion: rechazo o revision de otro SHA no habilitan cierre', () => {
  assert.equal(approvalValid({ ...base, decision: 'REJECT' }, SHA, HASH), false);
  assert.equal(approvalValid(base, 'c'.repeat(40), HASH), false);
});
