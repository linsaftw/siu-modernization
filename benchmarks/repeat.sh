#!/usr/bin/env bash
# Repite benchmarks/run.sh N veces. Cada repeticion: proyecto compose propio (siu-bench-rN),
# puertos propios (app 18179+N, web 18187+N), volumen propio (siu-bench-rN-db, BD fresca), baja sin -v.
# Uso: flock .artifacts/heavy.lock benchmarks/repeat.sh [N=3]
# k6 y el stack comparten host: ver docs/BENCHMARKS.md. Cada run.sh escribe su propio .artifacts/benchmarks/<stamp>/.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

N="${1:-3}"
LOG="$ROOT/.artifacts/benchmarks/repeat-$(date -u +%Y%m%dT%H%M%SZ).log"
mkdir -p "$(dirname "$LOG")"
log() { echo "$*" | tee -a "$LOG"; }

log "repeat: N=$N host=$(hostname -s) nproc=$(nproc) load_inicio=[$(cut -d' ' -f1-3 /proc/loadavg)]"

for i in $(seq 1 "$N"); do
  P="siu-bench-r$i"
  APP_PORT=$((18179 + i))
  WEB_PORT=$((18187 + i))
  export COMPOSE_PROJECT_NAME="$P" DEMO_APP_PORT="$APP_PORT" DEMO_WEB_PORT="$WEB_PORT"
  log "== rep $i project=$P app=127.0.0.1:$APP_PORT web=127.0.0.1:$WEB_PORT load_antes=[$(cut -d' ' -f1-3 /proc/loadavg)] $(date -u +%H:%M:%SZ)"
  if ! docker compose -f docker-compose.yml -f benchmarks/compose.bench.yml up -d --build --wait >>"$LOG" 2>&1; then
    log "rep $i: compose up FAILED (ver el log)"
    docker compose -f docker-compose.yml -f benchmarks/compose.bench.yml down >>"$LOG" 2>&1
    continue
  fi
  BENCH_PROJECT="$P" BENCH_BASE_URL="http://127.0.0.1:$APP_PORT" benchmarks/run.sh >>"$LOG" 2>&1
  log "rep $i run.sh exit=$? $(date -u +%H:%M:%SZ)"
  docker compose -f docker-compose.yml -f benchmarks/compose.bench.yml down >>"$LOG" 2>&1
  log "rep $i stack bajado sin -v exit=$?"
done

log "repeat done: $LOG load_fin=[$(cut -d' ' -f1-3 /proc/loadavg)]"
