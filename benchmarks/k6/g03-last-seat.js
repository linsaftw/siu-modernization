// G03 benchmark: N concurrent enrollment requests competing for the last seat(s) of one offering.
// Contract (docs/SPEC.md 5, 7; backend InscripcionController):
//   POST /api/demo/v1/inscripcion/solicitudes  body {"ofertaId": "..."}  header Idempotency-Key (required)
//   201 = seat confirmed, 202 = no seat (waitlist), 409 = business conflict (e.g. already enrolled).
// Pass criteria: accepted (201) <= SEATS, no status outside {201,202,409}, same-key replay keeps the status class.
// The DB oversell check (exactly SEATS confirmed, cupo_ocupado <= cupo_total) is done by benchmarks/run.sh.
//
// Env: BASE_URL, VUS, SEATS, OFFERING_ID (created by benchmarks/fixtures/g03-last-seat.sh), BENCH_ACCOUNTS.
import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';
import { ACCOUNTS, API, login, sessionHeaders } from './common.js';

const OFFERING_ID = __ENV.OFFERING_ID || 'demo-ultimo-cupo';
const SEATS = Number(__ENV.SEATS || 1);
const VUS = Number(__ENV.VUS || 100);

const accepted = new Counter('g03_accepted');
const waitlisted = new Counter('g03_waitlisted');
const conflict = new Counter('g03_conflict');
const unexpected = new Counter('g03_unexpected');
const replayMismatch = new Counter('g03_replay_mismatch');
const loginFailed = new Counter('g03_login_failed');

export const options = {
  scenarios: {
    last_seat: {
      executor: 'shared-iterations',
      vus: VUS,
      iterations: VUS,
      maxDuration: '3m',
    },
  },
  thresholds: {
    g03_accepted: [`count<=${SEATS}`],
    g03_unexpected: ['count==0'],
    g03_replay_mismatch: ['count==0'],
    g03_login_failed: ['count==0'],
    checks: ['rate==1.0'],
    // Sin umbral sobre el submetric, k6 no lo exporta al summary. p(99)>0 nunca falla; solo expone la serie.
    'http_req_duration{scenario:g03}': ['p(99)>0'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export function setup() {
  const sessions = [];
  for (const usuario of ACCOUNTS) {
    sessions.push(login(usuario));
  }
  return { sessions };
}

export default function (data) {
  const sess = data.sessions[(__VU - 1) % data.sessions.length];
  // La clave debe ser unica por corrida: el volumen siu-bench-db conserva claves de corridas previas,
  // y reusar una clave con otro ofertaId responde 422 clave_con_otro_cuerpo (verificado en 20261204T035153Z).
  const key = `${OFFERING_ID}-vu${__VU}-it${__ITER}`;
  const body = JSON.stringify({ ofertaId: OFFERING_ID });
  const params = {
    headers: sessionHeaders(sess, {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      [sess.csrfHeader]: sess.csrf,
      'Idempotency-Key': key,
    }),
    responseCallback: http.expectedStatuses(201, 202, 409),
    tags: { scenario: 'g03' },
  };

  const first = http.post(`${API}/inscripcion/solicitudes`, body, params);
  const ok = check(first, { 'g03 status in {201,202,409}': (r) => [201, 202, 409].includes(r.status) });
  if (!ok) {
    unexpected.add(1);
  } else if (first.status === 201) {
    accepted.add(1);
  } else if (first.status === 202) {
    waitlisted.add(1);
  } else {
    conflict.add(1);
  }

  // Safe repetition: same key must keep the same status (no second acceptance).
  const retry = http.post(`${API}/inscripcion/solicitudes`, body, params);
  if (retry.status !== first.status) {
    replayMismatch.add(1);
  }
  check(retry, { 'replay keeps status': (r) => r.status === first.status });
}

export function handleSummary(data) {
  const count = (name) => (data.metrics[name] ? data.metrics[name].values.count : 0);
  const lines = [
    `G03 last-seat: VUS=${VUS} SEATS=${SEATS} offering=${OFFERING_ID}`,
    `accepted(201)=${count('g03_accepted')} waitlisted(202)=${count('g03_waitlisted')} conflict(409)=${count('g03_conflict')} unexpected=${count('g03_unexpected')} replay_mismatch=${count('g03_replay_mismatch')}`,
    `oversell_by_k6_count=${count('g03_accepted') > SEATS ? 'YES' : 'no'}`,
  ];
  return { stdout: lines.join('\n') + '\n' };
}
