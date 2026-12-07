#!/usr/bin/env bash
# Nodo Node efimero para el diferencial: DB propia clonada del oraculo + build propio + proceso propio.
# Uso: scripts/diff/nodo.sh up <id> <puerto>   (compila, clona DB, arranca; imprime URL)
#      scripts/diff/nodo.sh rebuild <id> <puerto>  (recompila y reinicia solo el proceso, conserva la DB)
#      scripts/diff/nodo.sh cmp <id> <puerto>      (corre el comparador y resume por prefijo en $PREFIJO si existe)
#      scripts/diff/nodo.sh down <id> <puerto>     (para SOLO tu proceso, borra dist-<id> y la DB)
# Sin pkill -f. No toca el oraculo (18090) ni la DB siu_diff_java.
# Lock: este script NO toma lock propio; recibe el lock externo del owner pesado que lo invoca
#   (SIU_HEAVY_LOCK, default <git-common-dir>/siu-heavy.lock, con DEV_HEAVY_HELD=1 si el owner es dev.sh).
#   No envolverlo con un segundo flock: eso podria invertir el orden de adquisicion del lock.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$ROOT/scripts/lib/seguro.sh"
SCRATCH="${SCRATCH:-/tmp/claude-1000/s/177901989971/scratchpad}"
ACCION="${1:?up|rebuild|cmp|down}"; ID="${2:?id}"; PUERTO="${3:?puerto}"
DB="dif_${ID//-/_}"
PG=(docker exec -i siu-test-pg psql -U siu_test -q)
PID_FILE="$SCRATCH/nodo-$ID.pid"
LOG="$SCRATCH/nodo-$ID.log"

arrancar() {
  if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then kill "$(cat "$PID_FILE")"; sleep 1; fi
  # El hijo no debe heredar fds del lock (flock deja heavy.lock abierto en fd>2): cerrarlos todos antes de exec.
  ( for f in /proc/self/fd/*; do n=${f##*/}; if (( n > 2 )); then eval "exec ${n}>&-" 2>/dev/null || true; fi; done
    cd "$ROOT/backend-node" && exec env COMPAT_BASIC_USUARIO=guarani-compat-sintetico COMPAT_BASIC_CLAVE=compat-sintetica-2027 \
      NODE_ENV=production HOST=127.0.0.1 PORT="$PUERTO" \
      DATABASE_URL="postgres://siu_test:siu_test_local@127.0.0.1:55432/$DB" \
      node "dist-$ID/main.js" ) > "$LOG" 2>&1 < /dev/null &
  echo $! > "$PID_FILE"
  timeout 40 bash -c "until curl -s localhost:$PUERTO/ >/dev/null; do sleep 1; done" || { echo "no arranco; ver $LOG" >&2; tail -5 "$LOG" >&2; exit 1; }
  echo "node listo http://127.0.0.1:$PUERTO db=$DB pid=$(cat "$PID_FILE") log=$LOG"
}
compilar() { (cd "$ROOT/backend-node" && npx tsc -p tsconfig.build.json --outDir "dist-$ID" 2>&1 | head -20); }

case "$ACCION" in
  up)
    "${PG[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB WITH (FORCE)" -c "CREATE DATABASE $DB"
    docker exec siu-test-pg bash -c "pg_dump -U siu_test siu_diff_java | psql -U siu_test -q -d $DB" >/dev/null
    for f in "$ROOT"/backend-node/db/canonico/V1200__planning_esquema.sql \
             "$ROOT"/backend-node/db/canonico/V1300__knowledge_esquema.sql \
             "$ROOT"/backend-node/db/migrations/V15*.sql; do
      "${PG[@]}" -d "$DB" < "$f" >/dev/null 2>&1 || echo "aviso: $f dio error (puede ya estar aplicada)" >&2
    done
    compilar; arrancar ;;
  rebuild) compilar; arrancar ;;
  cmp)
    RUN="cmp-$ID-$(date -u +%H%M%S)"
    SIU_QA_ORACLE=http://127.0.0.1:18090 SIU_QA_NODE="http://127.0.0.1:$PUERTO" \
      SIU_QA_CREDENCIALES="$SCRATCH/cred.json" timeout 290 "$ROOT/scripts/diff/diff-routes.sh" "$RUN" 2>&1 | tail -1 | cut -c1-200 || true
    R="$ROOT/.artifacts/$RUN/diff/report.json"
    jq -c '.contadores' "$R"
    if [[ -n "${PREFIJO:-}" ]]; then
      echo "prefijo $PREFIJO:"; jq -r --arg p "$PREFIJO" '.resultados[]|select(.caso.plantilla|startswith($p))|"\(.estado) \(.caso.verbo) \(.caso.plantilla)"' "$R" | sort | uniq -c | sort -rn | head -40
    fi
    echo "report=$R" ;;
  down)
    if [[ -f "$PID_FILE" ]]; then matar_pid_propio "$(cat "$PID_FILE")" "dist-$ID"; rm -f "$PID_FILE"; fi
    rm -rf "$ROOT/backend-node/dist-$ID"
    soltar_db_propia "$DB" "${PG[@]}"
    echo "nodo $ID bajado" ;;
  *) echo "accion desconocida" >&2; exit 2 ;;
esac
