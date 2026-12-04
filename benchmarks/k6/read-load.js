// Read load on catalog and board endpoints at a fixed VU count (10 / 100 / 500 via env VUS).
// Fixed duration (DURATION seconds, default 60). Warmup is a separate, discarded run in benchmarks/run.sh.
// Every request expects HTTP 200: any other status counts as a failed request (http_req_failed).
// Endpoints mix: catalogo (carreras, periodos), tablero (diccionario). inscripcion/ofertas is excluded: it answers 401
// sin_identidad_alumno for every session today (see docs/BENCHMARKS.md), so including it would only measure that 401.
// Env: BASE_URL, VUS, DURATION, BENCH_ACCOUNTS.
import http from 'k6/http';
import { check, group } from 'k6';
import { ACCOUNTS, API, login, sessionHeaders } from './common.js';

const VUS = Number(__ENV.VUS || 10);
const DURATION = Number(__ENV.DURATION || 60);

export const options = {
  scenarios: {
    reads: {
      executor: 'constant-vus',
      vus: VUS,
      duration: `${DURATION}s`,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export function setup() {
  return { sessions: ACCOUNTS.map((u) => login(u)) };
}

const ENDPOINTS = [
  ['catalogo_carreras', '/catalogo/carreras'],
  ['catalogo_periodos', '/catalogo/periodos'],
  ['tablero_diccionario', '/tablero/diccionario?indicador=oferta'],
];

export default function (data) {
  const sess = data.sessions[(__VU - 1) % data.sessions.length];
  const params = {
    headers: sessionHeaders(sess, { Accept: 'application/json' }),
    responseCallback: http.expectedStatuses(200),
  };
  group('read', () => {
    for (const [name, path] of ENDPOINTS) {
      const res = http.get(`${API}${path}`, { ...params, tags: { name, scenario: 'read' } });
      check(res, { [`${name} 200`]: (r) => r.status === 200 });
    }
  });
}
