#!/usr/bin/env bash
# Runs the k6 benchmark suite against a running demo stack (make demo first).
# Uses a host k6 binary when present, otherwise the pinned grafana/k6 image.
# Results (JSON summary, console) go to .artifacts/benchmarks/ (git-ignored).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BASE_URL="${BENCH_BASE_URL:-http://127.0.0.1:8080}"
K6_IMAGE="${K6_IMAGE:-grafana/k6:1.8.3@sha256:2cd9cd09e4119340a122aaf06f30cf3009c19db23b87954909fba0d3eda58e08}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="$ROOT/.artifacts/benchmarks/$STAMP"
mkdir -p "$OUT_DIR"

if ! curl -fsS --max-time 5 "$BASE_URL/actuator/health/readiness" >/dev/null 2>&1; then
  echo "benchmark: $BASE_URL/actuator/health/readiness is not 200. Run: make demo" >&2
  exit 1
fi

K6_ENV=(
  -e "BASE_URL=$BASE_URL"
  -e "VUS=${BENCH_VUS:-100}"
  -e "SEATS=${BENCH_SEATS:-1}"
  -e "G03_PATH=${BENCH_G03_PATH:-}"
  -e "OFFERING_ID=${BENCH_OFFERING_ID:-demo-ultimo-cupo}"
)

if command -v k6 >/dev/null 2>&1; then
  k6 run "${K6_ENV[@]}" --summary-export "$OUT_DIR/g03-last-seat.summary.json" \
    "$ROOT/benchmarks/k6/g03-last-seat.js" | tee "$OUT_DIR/g03-last-seat.log"
else
  docker run --rm --network host \
    -v "$ROOT/benchmarks:/bench:ro" \
    -v "$OUT_DIR:/out" \
    "${K6_ENV[@]}" \
    "$K6_IMAGE" run --summary-export /out/g03-last-seat.summary.json \
    /bench/k6/g03-last-seat.js | tee "$OUT_DIR/g03-last-seat.log"
fi

echo "benchmark: results in $OUT_DIR"
