// D06: panel de la factoria: el origen (fixture sintetico vs evidencia real) siempre visible; informes invalidos se rechazan.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { etiquetaOrigen, leerInforme } from '../../../frontend/src/features/factory/factoryModel.ts';

const FIXTURE = join(__dirname, '../../../frontend/src/features/factory/informe-sintetico.json');

const base = {
  source: 'evidencia-real', run_id: 'r1', state: 'done', errors: [], open_attempts: [],
  metrics: {
    attempts_total: 2, attempts_closed: 2, attempts_open: 0, peak_distinct_agents: 1,
    wall_seconds: 10, agent_seconds: 10, cost: { status: 'unknown', unknown_count: 2 },
    budget: { limit: null, exceeded: null }, duplicate_events: 0,
  },
};

describe('D06 panel y evidencia', () => {
  it('el fixture sintetico generado por la CLI se lee con origen fixture-sintetico', () => {
    const json = JSON.parse(readFileSync(FIXTURE, 'utf8')) as unknown;
    const r = leerInforme(json);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.informe.source).toBe('fixture-sintetico');
  });

  it('informe de evidencia real se acepta y conserva el origen', () => {
    const r = leerInforme(base);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.informe.source).toBe('evidencia-real');
  });

  it('origen desconocido o ausente se rechaza', () => {
    expect(leerInforme({ ...base, source: 'inventado' }).ok).toBe(false);
    const { source: _s, ...sinOrigen } = base;
    expect(leerInforme(sinOrigen).ok).toBe(false);
  });

  it('no objeto, sin metrics, metricas no finitas y costo ausente se rechazan', () => {
    expect(leerInforme(null).ok).toBe(false);
    expect(leerInforme('texto').ok).toBe(false);
    expect(leerInforme({ ...base, metrics: undefined }).ok).toBe(false);
    expect(leerInforme({ ...base, metrics: { ...base.metrics, wall_seconds: NaN } }).ok).toBe(false);
    expect(leerInforme({ ...base, metrics: { ...base.metrics, cost: undefined } }).ok).toBe(false);
  });

  it('las etiquetas de origen distinguen sintetico de real', () => {
    expect(etiquetaOrigen('fixture-sintetico')).not.toBe(etiquetaOrigen('evidencia-real'));
    expect(etiquetaOrigen('fixture-sintetico').toUpperCase()).toContain('SINTETICO');
  });
});
