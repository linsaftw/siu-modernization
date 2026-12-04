// G03 benchmark: N concurrent requests competing for the last seat(s) of one offering.
// Pass criteria (docs/SPEC.md section 5 and 7): zero oversell, safe repetition, no unexpected errors.
//
//   accepted (201) must never exceed SEATS, regardless of VUS.
//   every request either gets 201 (seat taken), 409 (no seat / already enrolled), and nothing else.
//   a repeated request with the same Idempotency-Key must return the same status and must not
//   create a second acceptance.
//
// Run through scripts/benchmark.sh (make benchmark). Env: BASE_URL, VUS, SEATS, G03_PATH, OFFERING_ID.
// G03_PATH defaults to a PROPOSED path that the inscripcion module must confirm in contracts/demo-v1.yaml.
// Payload fields are PROPOSED too. Both are listed in docs/swarm/infra-requests.md as pending contract items.
import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8080';
const OFFERING_ID = __ENV.OFFERING_ID || 'demo-ultimo-cupo';
const G03_PATH =
  __ENV.G03_PATH || `/api/demo/v1/inscripcion/ofertas/${OFFERING_ID}/inscripciones`;
const SEATS = Number(__ENV.SEATS || 1);
const VUS = Number(__ENV.VUS || 100);

const accepted = new Counter('g03_accepted');
const full = new Counter('g03_full');
const unexpected = new Counter('g03_unexpected');
const replayMismatch = new Counter('g03_replay_mismatch');

export const options = {
  discardResponseBodies: false,
  scenarios: {
    last_seat: {
      executor: 'shared-iterations',
      vus: VUS,
      iterations: VUS,
      maxDuration: '2m',
    },
  },
  thresholds: {
    g03_accepted: [`count<=${SEATS}`],
    g03_unexpected: ['count==0'],
    g03_replay_mismatch: ['count==0'],
    http_req_duration: ['p(95)<1500', 'p(99)<3000'],
    checks: ['rate==1.0'],
  },
  // 409 is an expected business answer here, so it must not count as an HTTP failure.
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

const HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

function enrollmentBody(key) {
  // Synthetic applicant reference only. No real person data.
  return JSON.stringify({ solicitudId: key, alumnoRef: `ALU-SINTETICO-${__VU}` });
}

export default function () {
  const key = `g03-vu${__VU}-it${__ITER}`;
  const params = {
    headers: { ...HEADERS, 'Idempotency-Key': key },
    responseCallback: http.expectedStatuses(201, 409),
    tags: { scenario: 'g03' },
  };

  const first = http.post(`${BASE_URL}${G03_PATH}`, enrollmentBody(key), params);
  const firstOk = check(first, {
    'status is 201 or 409': (r) => r.status === 201 || r.status === 409,
  });
  if (!firstOk) {
    unexpected.add(1);
  } else if (first.status === 201) {
    accepted.add(1);
  } else {
    full.add(1);
  }

  // Safe repetition: same key, same outcome class, no extra acceptance.
  const retry = http.post(`${BASE_URL}${G03_PATH}`, enrollmentBody(key), params);
  if (retry.status !== first.status) {
    replayMismatch.add(1);
  }
  check(retry, { 'replay keeps status class': (r) => r.status === first.status });
}

export function handleSummary(data) {
  const accepts = data.metrics.g03_accepted ? data.metrics.g03_accepted.values.count : 0;
  const lines = [
    `G03 last-seat: VUS=${VUS} SEATS=${SEATS} accepted=${accepts}`,
    `oversell=${accepts > SEATS ? 'YES' : 'no'}`,
  ];
  return { stdout: lines.join('\n') + '\n' };
}
