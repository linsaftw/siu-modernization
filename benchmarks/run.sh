#!/usr/bin/env bash
# Benchmark driver: G03 last seat + read load at 10/100/500 VUS against the running demo stack.
# Usage: benchmarks/run.sh   (make demo first). Results: .artifacts/benchmarks/<stamp>/ (git-ignored).
# Does not stop on k6 threshold failures: they are data. Exit code is 0 unless the harness itself fails.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BENCH_PROJECT="${BENCH_PROJECT:-siu-bench}"
APP="$BENCH_PROJECT-app-1"; DB="$BENCH_PROJECT-db-1"; WEB="$BENCH_PROJECT-web-1"
BASE_URL="${BENCH_BASE_URL:-http://127.0.0.1:18080}"
WARMUP="${BENCH_WARMUP:-15}"
DURATION="${BENCH_DURATION:-60}"
G03_VUS="${BENCH_G03_VUS:-100}"
G03_SEATS="${BENCH_G03_SEATS:-1}"
READ_LEVELS="${BENCH_READ_LEVELS:-10 100 500}"
K6_IMAGE="${K6_IMAGE:-grafana/k6:1.8.3@sha256:2cd9cd09e4119340a122aaf06f30cf3009c19db23b87954909fba0d3eda58e08}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$ROOT/.artifacts/benchmarks/$STAMP"
OFFERING="bench-g03-${STAMP,,}"
mkdir -p "$OUT" && chmod 777 "$OUT"  # the k6 container runs as a non-root user and must write summaries here
SUMMARY="$OUT/summary.txt"
: > "$SUMMARY"
log() { echo "$*" | tee -a "$SUMMARY"; }

[[ "$(docker inspect $APP --format "{{.State.Health.Status}}" 2>/dev/null)" == healthy ]] && curl -fsS --max-time 5 -o /dev/null "$BASE_URL/api/demo/v1/acceso/csrf" || { echo "benchmark: app not healthy or $BASE_URL not reachable. Run: make demo" >&2; exit 1; }

# Environment snapshot (hardware and versions), written once per run.
{
  echo "stamp=$STAMP base_url=$BASE_URL warmup_s=$WARMUP duration_s=$DURATION g03_vus=$G03_VUS seats=$G03_SEATS read_levels=[$READ_LEVELS]"
  echo "k6_image=$K6_IMAGE"
  echo "--- host"; lscpu | grep -E "Model name|^CPU\(s\)|Thread|Core|MHz|L3" ; free -m | head -2
  echo "--- kernel: $(uname -sr)"
  echo "--- docker: $(docker version --format '{{.Server.Version}}')"
  echo "--- app image: $(docker inspect $APP --format '{{.Config.Image}} {{.Image}}')"
  echo "--- java (app container): $(docker exec $APP java -version 2>&1 | sed -n 1p)"
  echo "--- postgres: $(docker exec $DB postgres --version)"
  echo "--- web image: $(docker inspect $WEB --format '{{.Config.Image}} {{.Image}}')"
  echo "--- limits: app $(docker inspect $APP --format 'mem={{.HostConfig.Memory}} cpus={{.HostConfig.NanoCpus}}')"
} > "$OUT/environment.txt" 2>&1
log "benchmark: results in $OUT"

db() { docker exec $DB sh -c 'exec psql -X -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "$1"' _ "$1"; }

db_snapshot() {
  # $1 label. Oversell check: confirmed seats in DB vs cupo_total, and request outcome counts.
  log "db[$1] oferta=$OFFERING: $(db "SELECT 'cupo_total='||cupo_total||' cupo_ocupado='||cupo_ocupado||' abierta='||abierta FROM inscripcion_oferta WHERE institucion_id='1' AND oferta_id='$OFFERING'" 2>&1)"
  log "db[$1] solicitudes_por_estado: $(db "SELECT string_agg(estado||'='||n, ' ' ORDER BY estado) FROM (SELECT estado, count(*) n FROM inscripcion_solicitud WHERE institucion_id='1' AND oferta_id='$OFFERING' GROUP BY estado) s" 2>&1)"
  log "db[$1] lista_espera: $(db "SELECT count(*) FROM inscripcion_lista_espera WHERE institucion_id='1' AND oferta_id='$OFFERING'" 2>&1)"
}

# Background resource sampler (stream, stopped after each phase): one line per second per container.
start_stats() { # $1 file
  docker stats $APP $DB --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' > "$1" 2>/dev/null &
  STATS_PID=$!
}
stop_stats() { kill "$STATS_PID" 2>/dev/null; wait "$STATS_PID" 2>/dev/null; true; }

k6_run() { # $1 script (relative to benchmarks/), $2 out name, then env pairs as args 3..
  local script="$1" name="$2"; shift 2
  local envs=()
  for kv in "$@"; do envs+=(-e "$kv"); done
  docker run --rm --network host -v "$ROOT/benchmarks:/bench:ro" -v "$OUT:/out" \
    -e "BASE_URL=$BASE_URL" "${envs[@]}" "$K6_IMAGE" run \
    --summary-export "/out/$name.summary.json" "/bench/k6/$script" > "$OUT/$name.log" 2>&1
  echo $?
}

# ---- Phase 1: G03 last seat ----
log "== G03: VUS=$G03_VUS SEATS=$G03_SEATS offering=$OFFERING"
bash "$ROOT/benchmarks/fixtures/g03-last-seat.sh" "$OFFERING" "$G03_SEATS" >>"$SUMMARY" 2>&1 || log "fixture failed (see summary)"
db_snapshot before-g03
start_stats "$OUT/g03.stats"
G03_RC=$(k6_run g03-last-seat.js g03-last-seat VUS="$G03_VUS" SEATS="$G03_SEATS" OFFERING_ID="$OFFERING")
stop_stats
log "k6 g03 exit=$G03_RC (99 = threshold failed, see log)"
grep -E "G03 last-seat|accepted\(201\)|oversell" "$OUT/g03-last-seat.log" | tee -a "$SUMMARY"
db_snapshot after-g03
jq -r '.metrics | "k6 g03 http_req_duration p50=\(.http_req_duration.values.med)ms p95=\(.http_req_duration.values["p(95)"])ms p99=\(.http_req_duration.values["p(99)"])ms rps=\(.http_reqs.values.rate) failed_rate=\(.http_req_failed.values.rate)"' "$OUT/g03-last-seat.summary.json" 2>/dev/null | tee -a "$SUMMARY"

# ---- Phase 2: read load ----
for V in $READ_LEVELS; do
  log "== READ: VUS=$V warmup=${WARMUP}s duration=${DURATION}s"
  k6_run read-load.js "read-warmup-$V" VUS="$V" DURATION="$WARMUP" >/dev/null
  start_stats "$OUT/read-$V.stats"
  RRC=$(k6_run read-load.js "read-$V" VUS="$V" DURATION="$DURATION")
  stop_stats
  log "k6 read VUS=$V exit=$RRC"
  jq -r --arg v "$V" '.metrics | "read VUS=\($v) reqs=\(.http_reqs.values.count) rps=\(.http_reqs.values.rate|.*100|round/100) p50=\(.http_req_duration.values.med)ms p95=\(.http_req_duration.values["p(95)"])ms p99=\(.http_req_duration.values["p(99)"])ms failed_rate=\(.http_req_failed.values.rate)"' "$OUT/read-$V.summary.json" 2>/dev/null | tee -a "$SUMMARY"
  log "db[read-$V] active_conns: $(db "SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()" 2>&1)"
done

log "done: $OUT"
