// D06 revision de diff antes de cierre: el cierre exige APPROVED, aprobacion valida (revisor distinto del autor,
// mismo SHA) y el hash del diff revisado igual al diff actual. Un diff que quita aserciones no cierra.
import { createHash } from 'node:crypto';
import { transition } from './runstate.mts';
import { approvalValid, type ReviewRecord } from './review.mts';
import type { RunState } from './types.mts';

export function artifactHash(diff: string): string {
  return `sha256:${createHash('sha256').update(diff, 'utf8').digest('hex')}`;
}

const ASSERT_RE = /\b(assert|expect)\b/;

// Lineas de asercion eliminadas menos las agregadas. Positivo = el diff debilita pruebas.
export function assertionDelta(diff: string): number {
  let removed = 0;
  let added = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('---') || line.startsWith('+++')) continue;
    if (line.startsWith('-') && ASSERT_RE.test(line)) removed++;
    else if (line.startsWith('+') && ASSERT_RE.test(line)) added++;
  }
  return removed - added;
}

export type CloseResult = { ok: true; state: 'CLOSED' } | { ok: false; errors: string[] };

export function closeRun(input: {
  state: RunState;
  review: ReviewRecord | null;
  sha: string;
  diff: string;
}): CloseResult {
  const errors: string[] = [];
  if (input.diff.trim() === '') errors.push('diff vacio: no hay nada que revisar');
  if (input.review === null) errors.push('sin revision independiente');
  else if (!approvalValid(input.review, input.sha, artifactHash(input.diff))) {
    errors.push('aprobacion no valida para este SHA o diff (revisor autor, rechazo u otro hash)');
  }
  const delta = assertionDelta(input.diff);
  if (delta > 0) errors.push(`el diff elimina ${delta} aserciones sin reemplazo`);
  const t = transition(input.state, 'CLOSED');
  if (!t.ok) errors.push(t.error);
  return errors.length === 0 ? { ok: true, state: 'CLOSED' } : { ok: false, errors };
}
