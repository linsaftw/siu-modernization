// D06: el panel distingue fixtures de evidencia real y rechaza informes mal formados.
// La logica del panel vive en frontend/src/features/factory/factoryModel.ts (puro, sin React).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerInforme, etiquetaCosto, etiquetaOrigen } from '../../../frontend/src/features/factory/factoryModel.ts';

const base = {
  source: 'fixture-sintetico',
  run_id: 'r-fixture',
  state: 'CLOSED',
  open_attempts: [],
  errors: [],
  metrics: {
    attempts_total: 2, attempts_closed: 2, attempts_open: 0, peak_distinct_agents: 2,
    wall_seconds: 10, agent_seconds: 20, duplicate_events: 0,
    cost: { status: 'unknown', known_total: '0.000000', unknown_count: 2 },
    budget: { limit: null, exceeded: null },
  },
};

test('D06 informe sintetico se etiqueta como fixture y no como evidencia', () => {
  const r = leerInforme(base);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.match(etiquetaOrigen(r.informe.source), /FIXTURE SINTETICO/);
  assert.equal(etiquetaCosto(r.informe.metrics.cost), 'desconocido (sin costos registrados)');
});

test('D06 origen desconocido o metricas faltantes se rechazan', () => {
  assert.equal(leerInforme({ ...base, source: 'otro' }).ok, false);
  assert.equal(leerInforme({ ...base, metrics: undefined }).ok, false);
  assert.equal(leerInforme({ ...base, metrics: { ...base.metrics, wall_seconds: 'x' } }).ok, false);
  assert.equal(leerInforme(null).ok, false);
});

test('D06 costo parcial se muestra con faltantes', () => {
  const r = leerInforme({
    ...base, source: 'evidencia-real',
    metrics: { ...base.metrics, cost: { status: 'partial', known_total: '0.100000', unknown_count: 1 } },
  });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(etiquetaCosto(r.informe.metrics.cost), 'parcial: 0.100000 (faltan 1)');
});
