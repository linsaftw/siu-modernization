// Maquina de estados de run. Transiciones explicitas; estados terminales no salen.
import type { RunState } from './types.mts';

const NEXT: Record<RunState, readonly RunState[]> = {
  CREATED: ['PLANNED', 'FAILED', 'CANCELLED'],
  PLANNED: ['RUNNING', 'FAILED', 'CANCELLED'],
  RUNNING: ['INTEGRATING', 'FAILED', 'BLOCKED', 'CANCELLED'],
  INTEGRATING: ['VERIFYING', 'FAILED', 'BLOCKED', 'CANCELLED'],
  VERIFYING: ['REVIEW_READY', 'RUNNING', 'FAILED', 'BLOCKED', 'CANCELLED'], // RUNNING = rework tras fallo
  REVIEW_READY: ['APPROVED', 'RUNNING', 'FAILED', 'CANCELLED'], // RUNNING = revision rechazada
  APPROVED: ['CLOSED', 'CANCELLED'],
  CLOSED: [],
  FAILED: [],
  BLOCKED: [],
  CANCELLED: [],
};

export type Transition = { ok: true; state: RunState } | { ok: false; error: string };

export function transition(from: RunState, to: RunState): Transition {
  const allowed = NEXT[from];
  if (!allowed.includes(to)) return { ok: false, error: `transicion ilegal ${from} -> ${to}` };
  return { ok: true, state: to };
}

export function isTerminal(s: RunState): boolean {
  return NEXT[s].length === 0;
}
