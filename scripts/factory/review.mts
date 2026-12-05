// Revision independiente: el revisor no puede ser el autor ni un agente que haya tocado la tarea.
// La aprobacion queda ligada al SHA y al hash de artefacto; si cambia cualquiera, deja de valer.

export interface ReviewRecord {
  run_id: string;
  sha: string;
  artifact_hash: string;
  author_ids: string[];
  reviewer_id: string;
  decision: 'APPROVE' | 'REJECT';
  findings: string[];
}

export type ReviewResult = { ok: true; record: ReviewRecord } | { ok: false; error: string };

export function recordReview(input: ReviewRecord): ReviewResult {
  if (input.author_ids.includes(input.reviewer_id)) {
    return { ok: false, error: 'el revisor es autor de la tarea: revision no independiente' };
  }
  if (!/^[0-9a-f]{40,64}$/.test(input.sha)) return { ok: false, error: 'sha invalido' };
  if (!/^sha256:[0-9a-f]{64}$/.test(input.artifact_hash)) return { ok: false, error: 'artifact_hash invalido' };
  return { ok: true, record: input };
}

// Una aprobacion vale solo para el SHA y el artefacto que se revisaron.
export function approvalValid(record: ReviewRecord, currentSha: string, currentArtifactHash: string): boolean {
  return record.decision === 'APPROVE'
    && !record.author_ids.includes(record.reviewer_id)
    && record.sha === currentSha
    && record.artifact_hash === currentArtifactHash;
}
