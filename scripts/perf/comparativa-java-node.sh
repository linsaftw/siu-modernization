#!/usr/bin/env bash
# Comparativa acotada Java (oraculo, contenedor siu-diff-java-2) vs Node (nodo.sh bm 18370).
# Mide: RSS/HWM/PSS por proceso en reposo y tras cargas 10/100/500 concurrentes con curl+xargs -P;
# arranque de Node hasta health; percentiles p50/p95 por nivel. No toca backend-node/src ni el oraculo.
# Lock: el script toma SIU_HEAVY_LOCK (default <git-common-dir>/siu-heavy.lock), el mismo que dev.sh,
#   Makefile, test-db.sh y upgrade-historico-test.sh. NO envolver con un flock externo: si otro owner
#   pesado ya tiene el lock, exportar DEV_HEAVY_HELD=1 (reentrancia) en vez de tomar un segundo lock.
#   Sin lock en SIU_HEAVY_LOCK_TIMEOUT segundos (5 por defecto) falla cerrado con exit 76.
# Uso:
#   env SIU_QA_CREDENCIALES=<cred.json> SCRATCH=<dir> scripts/perf/comparativa-java-node.sh
# Salida: .artifacts/perf-comparativa-<UTC>/ (mem.jsonl, lat-*.txt, resumen.jsonl, node-arranque.log)
set -euo pipefail
export LC_ALL=C

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

# Lock global unico: mismo default y reentrancia que dev.sh; fail-closed (exit 76).
SIU_HEAVY_LOCK="${SIU_HEAVY_LOCK:-}"
SIU_HEAVY_LOCK_TIMEOUT="${SIU_HEAVY_LOCK_TIMEOUT:-5}"
if [ -z "$SIU_HEAVY_LOCK" ]; then
  common=$(git -C "$ROOT" rev-parse --git-common-dir 2>/dev/null) || common=""
  case "$common" in
    "") SIU_HEAVY_LOCK="$ROOT/.artifacts/heavy.lock" ;;
    /*) SIU_HEAVY_LOCK="$common/siu-heavy.lock" ;;
    *)  SIU_HEAVY_LOCK="$ROOT/$common/siu-heavy.lock" ;;
  esac
fi
heavy_lock() {
  [ "${DEV_HEAVY_HELD:-0}" = 1 ] && return 0  # reentrante: owner pesado ya activo, sin segundo lock
  command -v flock >/dev/null 2>&1 || { echo "comparativa: falta flock; no se ejecuta nada pesado (exit 76)" >&2; exit 76; }
  case "$SIU_HEAVY_LOCK_TIMEOUT" in ''|*[!0-9]*) echo "comparativa: SIU_HEAVY_LOCK_TIMEOUT debe ser positivo (exit 76)" >&2; exit 76;; esac
  [ "$SIU_HEAVY_LOCK_TIMEOUT" -gt 0 ] || { echo "comparativa: SIU_HEAVY_LOCK_TIMEOUT debe ser positivo (exit 76)" >&2; exit 76; }
  mkdir -p "$(dirname "$SIU_HEAVY_LOCK")" 2>/dev/null || { echo "comparativa: no se pudo crear el directorio de $SIU_HEAVY_LOCK (exit 76)" >&2; exit 76; }
  : >>"$SIU_HEAVY_LOCK" 2>/dev/null || { echo "comparativa: lock no escribible: $SIU_HEAVY_LOCK (exit 76)" >&2; exit 76; }
  exec 9>>"$SIU_HEAVY_LOCK"
  if ! flock -w "$SIU_HEAVY_LOCK_TIMEOUT" 9; then
    echo "comparativa: no se pudo tomar $SIU_HEAVY_LOCK en ${SIU_HEAVY_LOCK_TIMEOUT}s; otro owner pesado activo; no se espera ni se borra (exit 76)" >&2
    exit 76
  fi
  export DEV_HEAVY_HELD=1
}
heavy_lock

CRED="${SIU_QA_CREDENCIALES:?falta SIU_QA_CREDENCIALES (cred.json)}"
SCRATCH="${SCRATCH:?falta SCRATCH (directorio temporal de sesion)}"
CONT="${CONT:-siu-diff-java-2}"
JAVA_URL="${JAVA_URL:-http://127.0.0.1:18090}"
NODE_PORT="${NODE_PORT:-18370}"
NODE_URL="http://127.0.0.1:$NODE_PORT"
REQ="${REQ:-1000}"
read -r -a NIVELES <<< "${NIVELES:-10 100 500}"
# Solo rutas GET que responden 200 a sesion alumno (tablero exige ANALISTA: 403/404 descartado).
RUTAS=(/api/demo/v1/catalogo/carreras /api/demo/v1/catalogo/periodos)
TS="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$ROOT/.artifacts/perf-comparativa-$TS"
mkdir -p "$OUT"
SHA="$(git -C "$ROOT" rev-parse --short HEAD)"
MEM="$OUT/mem.jsonl"
RES="$OUT/resumen.jsonl"
JAR_J="$SCRATCH/perf-jar-java-$TS"
JAR_N="$SCRATCH/perf-jar-node-$TS"
FASE="reposo"
ms() { echo $(( ($(date +%s%N) - $1) / 1000000 )); }

# ---- sesion: CSRF + login con perfil alumno; cookie jar en SCRATCH (no en OUT) ----
login() { # base jar
  local base="$1" jar="$2" usr clv csrf nombre token body code
  usr=$(jq -r '.[]|select(.perfil=="alumno")|.usuario' "$CRED")
  clv=$(jq -r '.[]|select(.perfil=="alumno")|.clave' "$CRED")
  csrf=$(curl -s -c "$jar" -b "$jar" -H 'accept: application/json' "$base/api/demo/v1/acceso/csrf")
  nombre=$(jq -r .nombreCabecera <<<"$csrf"); token=$(jq -r .token <<<"$csrf")
  body="$jar.body"
  jq -n --arg u "$usr" --arg c "$clv" '{usuario:$u,clave:$c}' > "$body"
  code=$(curl -s -o /dev/null -w '%{http_code}' -c "$jar" -b "$jar" \
    -H 'content-type: application/json' -H 'accept: application/json' -H "$nombre: $token" \
    --data-binary @"$body" "$base/api/demo/v1/acceso/sesiones")
  rm -f "$body"
  echo "login $base HTTP $code" >&2
  [[ "$code" -lt 400 ]]
}

precheck() { # base jar -> codigos por ruta
  local base="$1" jar="$2" r
  for r in "${RUTAS[@]}"; do
    echo "precheck $base$r $(curl -s -o /dev/null -b "$jar" -w '%{http_code}' "$base$r")" >&2
  done
}

# ---- memoria: VmRSS/VmHWM siempre; PSS si /proc/<pid>/smaps_rollup es legible ----
mem() { # destino pid
  local d="$1" pid="$2" rss hwm pss
  rss=$(awk '/^VmRSS:/{print $2}' "/proc/$pid/status")
  hwm=$(awk '/^VmHWM:/{print $2}' "/proc/$pid/status")
  pss=$(awk '/^Pss:/{print $2}' "/proc/$pid/smaps_rollup" 2>/dev/null || true)
  [[ -n "$pss" ]] || pss=null
  local cg; cg=$("$ROOT/scripts/bench/mem.sh" java "$CONT" 2>/dev/null | jq -c '.mem_MiB' 2>/dev/null || echo null)
  [[ "$d" == node ]] && cg=null
  jq -cn --arg d "$d" --arg f "$FASE" --argjson pid "$pid" --argjson rss "$rss" --argjson hwm "$hwm" \
    --argjson pss "$pss" --argjson cg "${cg:-null}" \
    '{destino:$d,fase:$f,pid:$pid,rss_kB:$rss,hwm_kB:$hwm,pss_kB:$pss,cgroup_MiB:$cg}' >> "$MEM"
}

muestrear() { # pid archivo-salida (se detiene al borrar archivo.on)
  local pid="$1" f="$2"
  : > "$f"
  while [[ -e "$f.on" ]]; do
    awk '/^VmRSS:/{print $2}' "/proc/$pid/status" >> "$f" 2>/dev/null || break
    sleep 0.2
  done
}

# ---- carga: REQ peticiones round-robin a las rutas, P concurrentes ----
carga() { # base jar concurrencia salida -> escribe "http_code tiempo_s" por peticion
  local base="$1" jar="$2" c="$3" out="$4" i urls="$out.urls"
  : > "$urls"
  for ((i = 0; i < REQ; i++)); do echo "$base${RUTAS[$((i % ${#RUTAS[@]}))]}"; done > "$urls"
  xargs -P "$c" -I{} curl -s -o /dev/null -b "$jar" -w '%{http_code} %{time_total}\n' {} < "$urls" > "$out"
  rm -f "$urls"
}

percentiles() { # archivo -> "p50_ms p95_ms n errores"
  awk '{print $2*1000, $1}' "$1" | sort -n | awk '
    { a[NR]=$1; if ($2 != "200") e++ }
    END { n=NR; printf "%.2f %.2f %d %d\n", a[int(0.5*n+0.999)], a[int(0.95*n+0.999)], n, e+0 }'
}

medir_nivel() { # destino base jar nivel orden
  local d="$1" base="$2" jar="$3" n="$4" out="$OUT/lat-$d-c$n.txt" pid t0 secs sp rps p50 p95 cnt err ram_pico
  pid=$([[ "$d" == java ]] && docker inspect -f '{{.State.Pid}}' "$CONT" || cat "$SCRATCH/nodo-bm.pid")
  touch "$out.rss.on"
  muestrear "$pid" "$out.rss" & sp=$!
  t0=$(date +%s%N)
  carga "$base" "$jar" "$n" "$out"
  secs=$(awk -v a="$t0" -v b="$(date +%s%N)" 'BEGIN{printf "%.3f", (b-a)/1e9}')
  rm -f "$out.rss.on"; wait "$sp" || true
  read -r p50 p95 cnt err < <(percentiles "$out")
  rps=$(awk -v n="$cnt" -v s="$secs" 'BEGIN{printf "%.1f", n/s}')
  ram_pico=$(sort -n "$out.rss" | tail -1)
  local hwm; hwm=$(awk '/^VmHWM:/{print $2}' "/proc/$pid/status")
  rm -f "$out.rss"
  FASE="carga-c$n-$d" mem "$d" "$pid"
  jq -cn --arg d "$d" --argjson c "$n" --argjson req "$cnt" --argjson err "$err" --argjson s "$secs" \
    --argjson rps "$rps" --argjson p50 "$p50" --argjson p95 "$p95" --argjson pico "${ram_pico:-0}" --argjson hwm "$hwm" \
    '{destino:$d,concurrencia:$c,peticiones:$req,errores:$err,segundos:$s,rps:$rps,p50_ms:$p50,p95_ms:$p95,rss_pico_kB_muestreo:$pico,hwm_kB:$hwm}' >> "$RES"
}

# ---- 1. Java: sesion y prechequeo ----
echo "== sha $SHA out $OUT"
login "$JAVA_URL" "$JAR_J" || { echo "login java fallo" >&2; exit 1; }
precheck "$JAVA_URL" "$JAR_J"

# ---- 2. Node: preparar nodo (clona DB, compila, arranca) y medir preparacion ----
t0=$(date +%s%N)
SCRATCH="$SCRATCH" "$ROOT/scripts/diff/nodo.sh" up bm "$NODE_PORT" > "$OUT/node-up.txt" 2>&1
PREP_MS=$(ms "$t0")
NODE_PID=$(cat "$SCRATCH/nodo-bm.pid")
echo "node up (prep, incluye DB+tsc) ${PREP_MS} ms pid $NODE_PID" >&2

# ---- 3. Arranque hasta health: reiniciar solo el proceso con el mismo entorno ----
kill "$NODE_PID"; timeout 15 tail --pid="$NODE_PID" -f /dev/null || true
t0=$(date +%s%N)
( cd "$ROOT/backend-node" && exec env COMPAT_BASIC_USUARIO=guarani-compat-sintetico COMPAT_BASIC_CLAVE=compat-sintetica-2027 \
    NODE_ENV=production HOST=127.0.0.1 PORT="$NODE_PORT" \
    DATABASE_URL="postgres://siu_test:siu_test_local@127.0.0.1:55432/dif_bm" \
    node "dist-bm/main.js" ) > "$OUT/node-arranque.log" 2>&1 < /dev/null &
NODE_PID=$!
echo "$NODE_PID" > "$SCRATCH/nodo-bm.pid"
curl -s -o /dev/null --retry 1200 --retry-connrefused --retry-delay 0 --max-time 90 "$NODE_URL/" || true
HEALTH_MS=$(ms "$t0")
jq -cn --argjson h "$HEALTH_MS" --argjson p "$PREP_MS" '{fase:"arranque-node",health_ms:$h,preparacion_ms:$p}' >> "$RES"
echo "node health ${HEALTH_MS} ms" >&2
JAVA_LOG_ARR=$(docker logs "$CONT" 2>&1 | grep -o 'Started BackendApplication in [0-9.]* seconds' | tail -1 || true)
jq -cn --arg l "$JAVA_LOG_ARR" '{fase:"arranque-java-log",linea:$l}' >> "$RES"

# ---- 4. Node: sesion y prechequeo ----
login "$NODE_URL" "$JAR_N" || { echo "login node fallo" >&2; exit 1; }
precheck "$NODE_URL" "$JAR_N"

# ---- 5. Reposo ----
FASE=reposo-java; sleep 3; mem java "$(docker inspect -f '{{.State.Pid}}' "$CONT")"
FASE=reposo-node; mem node "$NODE_PID"

# ---- 6. Cargas: orden nivel -> destino, alternando el primero para repartir ruido ----
i=0
for n in "${NIVELES[@]}"; do
  if (( i % 2 == 0 )); then orden=(java node); else orden=(node java); fi
  for d in "${orden[@]}"; do
    if [[ "$d" == java ]]; then medir_nivel java "$JAVA_URL" "$JAR_J" "$n"; else medir_nivel node "$NODE_URL" "$JAR_N" "$n"; fi
  done
  i=$((i + 1))
  sleep 3
done
FASE=tras-carga-java; mem java "$(docker inspect -f '{{.State.Pid}}' "$CONT")"
FASE=tras-carga-node; mem node "$NODE_PID"

# ---- 7. Fase vitest backend del run de referencia (solo lectura) ----
VT="$ROOT/.artifacts/b2-d51c368/vitest-backend.log"
if [[ -f "$VT" ]]; then
  jq -cn --arg d "$(grep -m1 -o 'Duration  *[0-9.]*s' "$VT" | awk '{print $2}')" '{fase:"vitest-backend-b2-d51c368",duracion:$d}' >> "$RES"
fi

# ---- 8. Limpieza: bajar solo el nodo propio ----
"$ROOT/scripts/diff/nodo.sh" down bm "$NODE_PORT" > "$OUT/node-down.txt" 2>&1 || true
rm -f "$JAR_J" "$JAR_N"
echo "listo sha=$SHA out=$OUT"
