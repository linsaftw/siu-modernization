#!/usr/bin/env bash
# Benchmark comparativo Java (oraculo) vs Node sobre la misma carga k6 (benchmarks/k6/read-load.js).
# Umbrales FIJOS antes de medir (no se ajustan a posteriori):
#   - p95 mediano Node <= p95 mediano Java * (1 + P95_TOL_PCT/100), por cada nivel de VU (10/100/500)
#   - http_req_failed de Node < 1% (ya es threshold de k6; aqui se vuelve a exigir en el resumen)
# Metodo: REPS repeticiones (3 a 5), orden Java/Node alternado por repeticion, warmup corto por
# nivel, muestreo de CPU/RAM de los contenedores con docker stats si JAVA_CONTAINER/NODE_CONTAINER
# estan definidos. Cada corrida queda en .artifacts/<run-id>/ (manifest, events, sha256sums).
#
# Uso (un solo proceso pesado: tomar el lock antes):
#   flock "$(git rev-parse --git-common-dir)/siu-heavy.lock" benchmarks/compare.sh
# Variables: JAVA_URL NODE_URL REPS(3) VUS_LIST("10 100 500") DURATION(60) WARMUP(5)
#            JAVA_CONTAINER NODE_CONTAINER
# Exit: 0 umbrales OK; 1 umbral incumplido o k6 fallo; 3 preflight (URL o herramienta ausente).
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 70
RUNSH="$ROOT/scripts/evidence/run.sh"

P95_TOL_PCT=10
JAVA_URL="${JAVA_URL:-http://127.0.0.1:18080}"
NODE_URL="${NODE_URL:-http://127.0.0.1:18090}"
REPS="${REPS:-3}"
VUS_LIST="${VUS_LIST:-10 100 500}"
DURATION="${DURATION:-60}"
WARMUP="${WARMUP:-5}"
HEALTH="/api/demo/v1/health"

[[ "$REPS" =~ ^[3-5]$ ]] || { echo "compare: REPS debe ser 3, 4 o 5" >&2; exit 3; }
for tool in k6 jq curl; do
  command -v "$tool" >/dev/null 2>&1 || { echo "compare: falta '$tool' (no se instala aqui)" >&2; exit 3; }
done
for url in "$JAVA_URL" "$NODE_URL"; do
  curl -fsS --max-time 5 -o /dev/null "$url$HEALTH" || { echo "compare: health no responde en $url$HEALTH" >&2; exit 3; }
done

DIR="$(DEV_RUN_CMD="benchmarks/compare.sh" "$RUNSH" new bench)" || exit 3
ev() { "$RUNSH" event "$DIR" "$@" >/dev/null; }
ev bench.config ok "reps=$REPS vus=[$VUS_LIST] dur=${DURATION}s warmup=${WARMUP}s tol_p95=${P95_TOL_PCT}% java=$JAVA_URL node=$NODE_URL"
ev bench.hardware ok "nproc=$(nproc) load=$(cut -d' ' -f1-3 /proc/loadavg) mem_kb=$(awk '/MemTotal/{print $2}' /proc/meminfo)"

# Muestreador de CPU/RAM de un contenedor; devuelve el pid por stdout
sample_start() {  # sample_start <container> <file>
  local c="$1" f="$2"
  command -v docker >/dev/null 2>&1 || return 1
  ( while true; do
      docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' "$c" 2>/dev/null \
        | sed "s/^/$(date -u +%H:%M:%S) /" >> "$f"
      sleep 1
    done ) &
  echo $!
}

run_one() {  # run_one <stack> <url> <vus> <rep> ; devuelve exit de k6
  local stack="$1" url="$2" vus="$3" rep="$4" out cont pid rc=0 stats=""
  out="$DIR/reports/rep$rep-$stack-vus$vus.summary.json"
  cont=""; [ "$stack" = java ] && cont="${JAVA_CONTAINER:-}"; [ "$stack" = node ] && cont="${NODE_CONTAINER:-}"
  # warmup sin reporte
  BASE_URL="$url" VUS="$vus" DURATION="$WARMUP" k6 run --quiet "$ROOT/benchmarks/k6/read-load.js" \
    >"$DIR/logs/warmup-rep$rep-$stack-vus$vus.log" 2>&1
  if [ -n "$cont" ]; then
    pid=$(sample_start "$cont" "$DIR/reports/rep$rep-$stack-vus$vus.stats.txt") && stats="$pid"
  fi
  BASE_URL="$url" VUS="$vus" DURATION="$DURATION" k6 run --quiet --summary-export "$out" \
    "$ROOT/benchmarks/k6/read-load.js" >"$DIR/logs/rep$rep-$stack-vus$vus.log" 2>&1 || rc=$?
  [ -n "$stats" ] && { kill "$stats" 2>/dev/null; wait "$stats" 2>/dev/null; }
  ev bench.run "$([ "$rc" = 0 ] && echo ok || echo fail)" "rep=$rep stack=$stack vus=$vus k6_exit=$rc sampling=${cont:+docker}${cont:-none}"
  return "$rc"
}

fail=0
for rep in $(seq 1 "$REPS"); do
  if (( rep % 2 == 1 )); then order="java node"; else order="node java"; fi
  for vus in $VUS_LIST; do
    for stack in $order; do
      url="$JAVA_URL"; [ "$stack" = node ] && url="$NODE_URL"
      run_one "$stack" "$url" "$vus" "$rep" || fail=1
    done
  done
done

# Resumen: mediana por (stack, vus) sobre las repeticiones con summary valido
SUMMARY="$DIR/reports/summary.json"
rows="$DIR/reports/rows.jsonl"; : > "$rows"
for f in "$DIR"/reports/rep*-*-vus*.summary.json; do
  [ -f "$f" ] || continue
  base=$(basename "$f" .summary.json)            # rep1-java-vus10
  stack=$(echo "$base" | cut -d- -f2); vus=$(echo "$base" | sed 's/.*-vus//')
  jq -c --arg stack "$stack" --argjson vus "$vus" '{
      stack:$stack, vus:$vus,
      p95:.metrics.http_req_duration.values["p(95)"],
      rps:.metrics.http_reqs.values.rate,
      failed:.metrics.http_req_failed.values.rate }' "$f" >> "$rows"
done
jq -s --argjson tol "$P95_TOL_PCT" '
  def med: sort | if length == 0 then null else .[(length / 2 | floor)] end;
  group_by(.stack + "|" + (.vus|tostring)) | map({
    stack: .[0].stack, vus: .[0].vus, n: length,
    p95_med_ms: (map(.p95) | med), rps_med: (map(.rps) | med),
    failed_max: (map(.failed) | max)
  }) as $agg
  | ($agg | map(select(.stack=="java"))) as $j
  | ($agg | map(select(.stack=="node"))) as $n
  | [ $n[] as $nn
      | ($j | map(select(.vus == $nn.vus)) | first) as $jj
      | { vus: $nn.vus, n_java: ($jj.n // 0), n_node: $nn.n,
          java_p95_med_ms: ($jj.p95_med_ms // null), node_p95_med_ms: $nn.p95_med_ms,
          java_rps_med: ($jj.rps_med // null), node_rps_med: $nn.rps_med,
          node_failed_max: $nn.failed_max,
          p95_ok: (($jj != null) and ($nn.p95_med_ms <= $jj.p95_med_ms * (1 + $tol/100))),
          errors_ok: ($nn.failed_max < 0.01) } ] as $levels
  | { tolerance_pct: $tol, levels: $levels,
      all_ok: (($levels | length) > 0 and all($levels[]; .p95_ok and .errors_ok)) }
' "$rows" > "$SUMMARY" || { echo "compare: no se pudo agregar" >&2; fail=1; }

if [ -s "$SUMMARY" ] && jq -e '.all_ok and ([.levels[] | (.p95_ok and .errors_ok)] | all)' "$SUMMARY" >/dev/null 2>&1; then
  echo "compare: umbrales OK (ver $SUMMARY)"
else
  echo "compare: umbral INCUMPLIDO o datos insuficientes (ver $SUMMARY)"
  fail=1
fi

"$RUNSH" finalize "$DIR" "$fail" >/dev/null
echo "$DIR"
exit "$fail"
