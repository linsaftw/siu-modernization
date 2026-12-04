// Modelo puro del panel de fabrica: valida el informe JSON de `scripts/dev.sh factory report` sin React.
// El origen se muestra siempre: "fixture-sintetico" o "evidencia-real". Nunca se mezclan.

export type OrigenInforme = 'fixture-sintetico' | 'evidencia-real';

export interface InformeFabrica {
  source: OrigenInforme;
  run_id: string | null;
  state: string | null;
  open_attempts: string[];
  errors: string[];
  metrics: {
    attempts_total: number;
    attempts_closed: number;
    attempts_open: number;
    peak_distinct_agents: number;
    wall_seconds: number;
    agent_seconds: number;
    cost: { status: 'unknown' | 'partial' | 'known'; known_total: string; unknown_count: number };
    budget: { limit: string | null; exceeded: boolean | null };
    duplicate_events: number;
  };
}

export type Resultado = { ok: true; informe: InformeFabrica } | { ok: false; error: string };

const ORIGENES: readonly string[] = ['fixture-sintetico', 'evidencia-real'];

function esNumero(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function leerInforme(json: unknown): Resultado {
  if (typeof json !== 'object' || json === null) return { ok: false, error: 'el archivo no contiene un objeto JSON' };
  const o = json as Record<string, unknown>;
  if (typeof o['source'] !== 'string' || !ORIGENES.includes(o['source'])) {
    return { ok: false, error: 'origen desconocido: el informe debe ser fixture-sintetico o evidencia-real' };
  }
  const m = o['metrics'] as Record<string, unknown> | undefined;
  if (typeof m !== 'object' || m === null) return { ok: false, error: 'falta metrics' };
  const cost = m['cost'] as Record<string, unknown> | undefined;
  const numeros = [m['attempts_total'], m['attempts_closed'], m['attempts_open'], m['peak_distinct_agents'], m['wall_seconds'], m['agent_seconds']];
  if (!numeros.every(esNumero)) return { ok: false, error: 'metricas numericas invalidas' };
  if (typeof cost !== 'object' || cost === null || typeof cost['status'] !== 'string') {
    return { ok: false, error: 'costo invalido' };
  }
  const errores = Array.isArray(o['errors']) ? o['errors'].filter((e): e is string => typeof e === 'string') : [];
  const abiertos = Array.isArray(o['open_attempts']) ? o['open_attempts'].filter((e): e is string => typeof e === 'string') : [];
  const budget = m['budget'] as Record<string, unknown> | undefined;
  return {
    ok: true,
    informe: {
      source: o['source'] as OrigenInforme,
      run_id: typeof o['run_id'] === 'string' ? o['run_id'] : null,
      state: typeof o['state'] === 'string' ? o['state'] : null,
      open_attempts: abiertos,
      errors: errores,
      metrics: {
        attempts_total: m['attempts_total'] as number,
        attempts_closed: m['attempts_closed'] as number,
        attempts_open: m['attempts_open'] as number,
        peak_distinct_agents: m['peak_distinct_agents'] as number,
        wall_seconds: m['wall_seconds'] as number,
        agent_seconds: m['agent_seconds'] as number,
        cost: {
          status: cost['status'] as 'unknown' | 'partial' | 'known',
          known_total: typeof cost['known_total'] === 'string' ? cost['known_total'] : 'unknown',
          unknown_count: esNumero(cost['unknown_count']) ? cost['unknown_count'] : 0,
        },
        budget: {
          limit: budget && typeof budget['limit'] === 'string' ? budget['limit'] : null,
          exceeded: budget && typeof budget['exceeded'] === 'boolean' ? budget['exceeded'] : null,
        },
        duplicate_events: esNumero(m['duplicate_events']) ? m['duplicate_events'] : 0,
      },
    },
  };
}

export function etiquetaOrigen(o: OrigenInforme): string {
  return o === 'fixture-sintetico' ? 'FIXTURE SINTETICO: no es evidencia de ejecucion real' : 'EVIDENCIA REAL del ledger';
}

export function etiquetaCosto(c: InformeFabrica['metrics']['cost']): string {
  if (c.status === 'unknown') return 'desconocido (sin costos registrados)';
  if (c.status === 'partial') return `parcial: ${c.known_total} (faltan ${c.unknown_count})`;
  return c.known_total;
}
