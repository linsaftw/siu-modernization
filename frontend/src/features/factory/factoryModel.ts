// Modelo puro del panel de fabrica: valida el informe JSON de `scripts/dev.sh factory report` sin React.
// El origen se muestra siempre: "fixture-sintetico" o "evidencia-real". Nunca se mezclan.

import type {
  Baseline,
  Control,
  Presupuesto,
  RespuestaBaseline,
  RespuestaDag,
  RespuestaLicencias,
  RespuestaRevision,
} from './api.js';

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
/** D03: solo se afirma control si el informe trae un limite; nunca se inventa uno. */
export function etiquetaPresupuesto(m: InformeFabrica['metrics']): string {
  const consumo = m.cost.status === 'unknown' ? 'desconocido' : m.cost.known_total;
  const estado = m.budget.exceeded === true ? 'limite superado'
    : m.budget.exceeded === false ? 'dentro del limite'
      : 'sin verificacion de limite';
  return `limite ${m.budget.limit}; consumo ${consumo}; ${estado}`;
}

// Texto único para ausencias declaradas por la API (501 o disponible:false). Nunca se completa
// con el mensaje crudo del servidor: puede incluir trazas o rutas internas.
export const SIN_CAPACIDAD = 'capacidad no disponible en esta versión';

export function etiquetaPaginacion(
  offset: number | null | undefined,
  limit: number | null | undefined,
  total: number | null | undefined,
): string {
  if (!esNumero(offset) || !esNumero(limit) || !esNumero(total)) return 'sin paginación verificable';
  if (total === 0) return '0 de 0';
  return `mostrando ${offset + 1}-${Math.min(offset + limit, total)} de ${total}`;
}

/** D03 desde el endpoint real; devuelve null cuando el servidor no entrego presupuesto. */
export function etiquetaPresupuestoReal(p: Presupuesto | null): string | null {
  if (p === null) return null;
  const consumo = p.estado_costo === 'unknown' || p.consumo === null ? 'desconocido' : p.consumo;
  const estado = p.excedido === true ? 'limite superado'
    : p.excedido === false ? 'dentro del limite'
      : 'sin verificacion de limite';
  return `limite ${p.limite ?? 'sin limite'}; consumo ${consumo}; ${estado}`;
}

export function etiquetaDag(d: RespuestaDag): string {
  if (!d.disponible) return SIN_CAPACIDAD;
  const orden = (d.orden ?? []).slice(0, 8).join(' → ') || 'sin orden';
  const tareas = d.tareas.slice(0, 8)
    .map((t: RespuestaDag['tareas'][number]) => t.id).join(', ') || 'sin tareas';
  return `${d.tareas.length} de ${d.total} tareas (${etiquetaPaginacion(d.offset, d.limit, d.total)}); `
    + `orden ${orden}; tareas ${tareas}; base SHA ${d.base_sha ?? 'sin SHA'}`;
}

function etiquetaRun(r: { tap: { pass: number; tests: number; fail: number }; exitCode: number | null } | null, nombre: string): string {
  if (r === null) return `${nombre} sin ejecución`;
  return `${nombre} ${r.tap.pass}/${r.tap.tests} pass, ${r.tap.fail} fail, exit ${r.exitCode ?? 'sin código'}`;
}

export function etiquetaBaseline(b: RespuestaBaseline): string {
  if (!b.disponible || b.baseline === null) return SIN_CAPACIDAD;
  const dato: Baseline = b.baseline;
  return `veredicto ${dato.veredicto}, etiqueta ${dato.etiqueta}, test_hash ${dato.test_hash ?? 'sin hash'}; `
    + `${etiquetaRun(dato.rojo, 'rojo')}; ${etiquetaRun(dato.verde, 'verde')}`;
}

export function etiquetaRevision(r: RespuestaRevision): string {
  if (!r.disponible || r.revision === null) return SIN_CAPACIDAD;
  return `SHA ${r.revision.head_sha || r.revision.artifact_hash || 'sin SHA'}; `
    + `decisión ${r.revision.decision ?? 'sin decisión'}; `
    + `${r.total} artefactos (${etiquetaPaginacion(r.offset, r.limit, r.total)}); `
    + `aprobada para este SHA: ${r.revision.aprobada_para_este_sha ? 'sí' : 'no'}`;
}

export function etiquetaLicencias(l: RespuestaLicencias): string {
  if (!l.disponible) return SIN_CAPACIDAD;
  return `${l.sboms ?? 0} SBOM; ${l.total} componentes; ${l.componentes_sin_licencia} sin licencia; `
    + `${l.licencias_prohibidas} licencias prohibidas; ${etiquetaPaginacion(l.offset, l.limit, l.total)}`;
}

/** D04: se afirma únicamente el control declarado en código, con su evidencia; nunca un secreto. */
export function etiquetaControl(c: Control | undefined, nombre: string): string {
  if (c === undefined || c.estado !== 'activo') return `${nombre}: ${SIN_CAPACIDAD}`;
  return `${nombre}: control ${c.estado} declarado en ${c.evidencia}; la API no ejecuta la prueba`;
}
