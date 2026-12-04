// PR draft local en markdown. No hace push, merge, release ni cierre de ticket.
import type { ReviewRecord } from './review.mts';
import { approvalValid } from './review.mts';

export interface Artifact {
  path: string;
  sha256: string; // sha256:<hex>
}

export interface PrDraftInput {
  run_id: string;
  title: string;
  base_sha: string;
  head_sha: string;
  synthetic: boolean;
  changed_paths: string[];
  artifacts: Artifact[];
  verdicts: { name: string; verdict: string; label: 'synthetic' | 'real' }[];
  review: ReviewRecord | null;
  artifact_hash: string; // hash del conjunto de artefactos que se aprueba
}

export function renderPrDraft(input: PrDraftInput): string {
  const approved =
    input.review !== null && approvalValid(input.review, input.head_sha, input.artifact_hash);
  const lines: string[] = [];
  lines.push(`# ${input.title}`);
  lines.push('');
  lines.push('> DRAFT LOCAL. No hay push, merge, release ni cierre de ticket. Solo para revision humana.');
  lines.push('');
  lines.push(`- Run: \`${input.run_id}\``);
  lines.push(`- Base SHA: \`${input.base_sha}\``);
  lines.push(`- Head SHA: \`${input.head_sha}\``);
  lines.push(`- Hash de artefactos: \`${input.artifact_hash}\``);
  lines.push(`- Origen de casos: ${input.synthetic ? 'SINTETICO (fixture aislado etiquetado)' : 'real'}`);
  lines.push(`- Revision independiente: ${approved ? 'APROBADA para este SHA y hash' : 'NO VALIDA para este SHA (falta o cambio posterior)'}`);
  if (input.review !== null) {
    lines.push(`- Revisor: \`${input.review.reviewer_id}\` (autores: ${input.review.author_ids.map((a) => `\`${a}\``).join(', ')})`);
    lines.push(`- Decision: ${input.review.decision}; hallazgos: ${input.review.findings.length}`);
  }
  lines.push('');
  lines.push('## Veredictos');
  lines.push('');
  lines.push('| Caso | Veredicto | Origen |');
  lines.push('|---|---|---|');
  for (const v of input.verdicts) lines.push(`| ${v.name} | ${v.verdict} | ${v.label} |`);
  lines.push('');
  lines.push('## Archivos cambiados');
  lines.push('');
  for (const p of input.changed_paths) lines.push(`- \`${p}\``);
  lines.push('');
  lines.push('## Evidencia (sha256)');
  lines.push('');
  lines.push('| Archivo | Hash |');
  lines.push('|---|---|');
  for (const a of input.artifacts) lines.push(`| \`${a.path}\` | \`${a.sha256}\` |`);
  lines.push('');
  return lines.join('\n');
}
