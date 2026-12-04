// D05: revision independiente (revisor != autor), aprobacion ligada a SHA y hash, PR draft sin push.
import { describe, expect, it } from 'vitest';
import { recordReview, approvalValid } from '../../../scripts/factory/review.mts';
import { renderPrDraft } from '../../../scripts/factory/prdraft.mts';

const SHA = 'b'.repeat(40);
const SHA2 = 'c'.repeat(40);
const HASH = 'sha256:' + 'd'.repeat(64);
const HASH2 = 'sha256:' + 'e'.repeat(64);
const base = { run_id: 'r1', sha: SHA, artifact_hash: HASH, author_ids: ['agente-a'], reviewer_id: 'agente-r', decision: 'APPROVE' as const, findings: [] };

describe('D05 revision independiente', () => {
  it('revisor igual al autor se rechaza', () => {
    const r = recordReview({ ...base, reviewer_id: 'agente-a' });
    expect(r.ok).toBe(false);
  });

  it('sha o hash mal formados se rechazan', () => {
    expect(recordReview({ ...base, sha: 'zz' }).ok).toBe(false);
    expect(recordReview({ ...base, artifact_hash: 'md5:1' }).ok).toBe(false);
  });

  it('revision valida se acepta', () => {
    const r = recordReview(base);
    expect(r.ok).toBe(true);
  });

  it('aprobacion vale solo para el SHA y hash revisados', () => {
    expect(approvalValid(base, SHA, HASH)).toBe(true);
    expect(approvalValid(base, SHA2, HASH)).toBe(false);
    expect(approvalValid(base, SHA, HASH2)).toBe(false);
    expect(approvalValid({ ...base, decision: 'REJECT' }, SHA, HASH)).toBe(false);
  });
});

describe('D05 PR draft local', () => {
  it('el draft declara SHAs, rutas y marca sintetica sin push', () => {
    const body = renderPrDraft({ run_id: 'r1', title: 'Parche sintetico', base_sha: SHA, head_sha: SHA2,
      synthetic: true, changed_paths: ['scripts/factory/dag.mts'],
      artifacts: [{ path: 'scripts/factory/dag.mts', sha256: HASH }],
      verdicts: [{ name: 'd01', verdict: 'PASS', label: 'synthetic' }],
      review: null, artifact_hash: HASH });
    expect(body).toContain(SHA);
    expect(body).toContain(SHA2);
    expect(body).toContain('scripts/factory/dag.mts');
    expect(body).toContain(HASH);
    expect(body.toLowerCase()).toContain('sintetico');
  });
});
