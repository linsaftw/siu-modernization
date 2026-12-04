// Metricas reales de un ledger: pico de agentes activos (intervalos semiabiertos [start,end)),
// wall time vs suma de agent-seconds, y costo con estado unknown/partial/known.
import type { LedgerEvent } from './types.mts';
import type { AttemptState } from './ledger.mts';

export interface Interval {
  attempt_id: string;
  agent_id: string;
  startMs: number;
  endMs: number;
}

export interface Metrics {
  attempts_total: number;
  attempts_closed: number;
  attempts_open: number; // OPEN: sin attempt_finished; excluido de intervalos
  peak_distinct_agents: number;
  wall_seconds: number;
  agent_seconds: number;
  cost: { status: 'unknown' | 'partial' | 'known'; known_total: string; unknown_count: number };
  budget: { limit: string | null; exceeded: boolean | null };
  duplicate_events: number;
}

const MICRO = 1_000_000n;

// Decimal string -> micro-unidades (BigInt). Evita float en dinero.
export function decimalToMicro(s: string): bigint {
  const [int = '0', frac = ''] = s.split('.');
  return BigInt(int) * MICRO + BigInt(frac.padEnd(6, '0').slice(0, 6));
}

export function microToDecimal(m: bigint): string {
  const q = m / MICRO;
  const r = (m % MICRO).toString().padStart(6, '0');
  return `${q.toString()}.${r}`;
}

export function intervalsFromAttempts(attempts: readonly AttemptState[]): {
  closed: Interval[];
  invalid: string[];
} {
  const closed: Interval[] = [];
  const invalid: string[] = [];
  for (const a of attempts) {
    if (a.endTs === null) continue;
    const startMs = Date.parse(a.startTs);
    const endMs = Date.parse(a.endTs);
    if (!(endMs > startMs)) {
      invalid.push(`${a.attempt_id}: duracion no positiva (${a.startTs} -> ${a.endTs})`);
      continue;
    }
    closed.push({ attempt_id: a.attempt_id, agent_id: a.agent_id, startMs, endMs });
  }
  return { closed, invalid };
}

// Barrido: a igual instante, los fin (-1) se procesan antes que los inicio (+1). Eso es semiabierto [start,end).
// El pico cuenta agentes distintos con al menos un intervalo activo.
export function peakDistinctAgents(intervals: readonly Interval[]): number {
  const points: { t: number; d: -1 | 1; agent: string }[] = [];
  for (const i of intervals) {
    points.push({ t: i.startMs, d: 1, agent: i.agent_id });
    points.push({ t: i.endMs, d: -1, agent: i.agent_id });
  }
  points.sort((a, b) => a.t - b.t || a.d - b.d);
  const count = new Map<string, number>();
  let active = 0;
  let peak = 0;
  for (const p of points) {
    const c = count.get(p.agent) ?? 0;
    if (p.d === 1) {
      count.set(p.agent, c + 1);
      if (c === 0) active++;
      if (active > peak) peak = active;
    } else {
      count.set(p.agent, c - 1);
      if (c - 1 === 0) active--;
    }
  }
  return peak;
}

export function wallSeconds(intervals: readonly Interval[]): number {
  if (intervals.length === 0) return 0;
  const minStart = Math.min(...intervals.map((i) => i.startMs));
  const maxEnd = Math.max(...intervals.map((i) => i.endMs));
  return (maxEnd - minStart) / 1000;
}

export function agentSeconds(intervals: readonly Interval[]): number {
  return intervals.reduce((acc, i) => acc + (i.endMs - i.startMs), 0) / 1000;
}

export function costOf(attempts: readonly AttemptState[], budgetLimit: string | null): Metrics['cost'] & { exceeded: boolean | null } {
  let known = 0n;
  let unknown = 0;
  let knownCount = 0;
  for (const a of attempts) {
    if (a.endTs === null) continue;
    if (a.cost === null) {
      unknown++;
    } else {
      known += decimalToMicro(a.cost);
      knownCount++;
    }
  }
  const status: Metrics['cost']['status'] =
    knownCount === 0 ? 'unknown' : unknown > 0 ? 'partial' : 'known';
  const exceeded =
    budgetLimit === null ? null : known > decimalToMicro(budgetLimit);
  return {
    status,
    known_total: microToDecimal(known),
    unknown_count: unknown,
    exceeded,
  };
}

export function computeMetrics(
  events: readonly LedgerEvent[],
  attempts: readonly AttemptState[],
  budgetLimit: string | null,
): { metrics: Metrics; invalid: string[] } {
  const { closed, invalid } = intervalsFromAttempts(attempts);
  const cost = costOf(attempts, budgetLimit);
  const seen = new Map<string, number>();
  for (const e of events) seen.set(e.event_id, (seen.get(e.event_id) ?? 0) + 1);
  const duplicates = [...seen.values()].filter((n) => n > 1).length;
  const { exceeded, ...costPublic } = cost;
  return {
    metrics: {
      attempts_total: attempts.length,
      attempts_closed: closed.length,
      attempts_open: attempts.filter((a) => a.endTs === null).length,
      peak_distinct_agents: peakDistinctAgents(closed),
      wall_seconds: wallSeconds(closed),
      agent_seconds: agentSeconds(closed),
      cost: costPublic,
      budget: { limit: budgetLimit, exceeded },
      duplicate_events: duplicates,
    },
    invalid,
  };
}
