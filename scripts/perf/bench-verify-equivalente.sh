#!/usr/bin/env bash
# Microbench del MISMO HEAD: Node (tsc, vitest, arranque a health) y Java (mvn compile, mvn verify, arranque a health).
# 5 repeticiones medidas por escenario y cache (cold/warm), con 1 warmup corto NO medido por escenario.
# Salida: .artifacts/perf-<RUN_ID>/mediciones.tsv (una fila por repeticion) y resumen.tsv (mediana y rango).
# Uso: scripts/perf/bench-verify-equivalente.sh [node|java|all]
# Lock: el script toma SIU_HEAVY_LOCK (default <git-common-dir>/siu-heavy.lock), el mismo que dev.sh,
#   Makefile, test-db.sh y upgrade-historico-test.sh. NO envolver con un flock externo: si otro owner
#   pesado ya tiene el lock, exportar DEV_HEAVY_HELD=1 (reentrancia) en vez de tomar un segundo lock.
#   Sin lock en SIU_HEAVY_LOCK_TIMEOUT segundos (5 por defecto) falla cerrado con exit 76.
# Variables: SIU_BENCH_PG_URL, SIU_BENCH_PG_USER, SIU_BENCH_PG_PASSWORD, SIU_BENCH_PG_DB,
#   SIU_BENCH_REPS (>=5), SIU_BENCH_WARMUP, SIU_BENCH_DB_POOL_MAX, SIU_BENCH_DB_IDLE_TIMEOUT_MS,
#   SIU_BENCH_VITEST_WORKERS, SIU_BENCH_JAVA_POOL_MAX, RUN_ID.
# No es prueba de carga sostenida; ver docs/engineering/BENCHMARKS.md.
set -uo pipefail
export LC_ALL=C
ROOT=$(cd "$(dirname "$0")/../.." && pwd)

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
  command -v flock >/dev/null 2>&1 || { echo "bench: falta flock; no se ejecuta nada pesado (exit 76)" >&2; exit 76; }
  case "$SIU_HEAVY_LOCK_TIMEOUT" in ''|*[!0-9]*) echo "bench: SIU_HEAVY_LOCK_TIMEOUT debe ser positivo (exit 76)" >&2; exit 76;; esac
  [ "$SIU_HEAVY_LOCK_TIMEOUT" -gt 0 ] || { echo "bench: SIU_HEAVY_LOCK_TIMEOUT debe ser positivo (exit 76)" >&2; exit 76; }
  mkdir -p "$(dirname "$SIU_HEAVY_LOCK")" 2>/dev/null || { echo "bench: no se pudo crear el directorio de $SIU_HEAVY_LOCK (exit 76)" >&2; exit 76; }
  : >>"$SIU_HEAVY_LOCK" 2>/dev/null || { echo "bench: lock no escribible: $SIU_HEAVY_LOCK (exit 76)" >&2; exit 76; }
  exec 9>>"$SIU_HEAVY_LOCK"
  if ! flock -w "$SIU_HEAVY_LOCK_TIMEOUT" 9; then
    echo "bench: no se pudo tomar $SIU_HEAVY_LOCK en ${SIU_HEAVY_LOCK_TIMEOUT}s; otro owner pesado activo; no se espera ni se borra (exit 76)" >&2
    exit 76
  fi
  export DEV_HEAVY_HELD=1
}
heavy_lock

WHAT=${1:-all}

REPS=${SIU_BENCH_REPS:-5}
if ! [[ "$REPS" =~ ^[0-9]+$ ]] || (( REPS < 5 )); then
  echo "ERROR: SIU_BENCH_REPS debe ser entero >= 5 (mandato §10)" >&2
  exit 2
fi
WARMUP=${SIU_BENCH_WARMUP:-1}
[[ "$WARMUP" =~ ^[0-9]+$ ]] || WARMUP=1
DB_POOL_MAX=${SIU_BENCH_DB_POOL_MAX:-2}
DB_IDLE_TIMEOUT_MS=${SIU_BENCH_DB_IDLE_TIMEOUT_MS:-1000}
VITEST_WORKERS=${SIU_BENCH_VITEST_WORKERS:-2}
JAVA_POOL_MAX=${SIU_BENCH_JAVA_POOL_MAX:-3}

RUN_ID=${RUN_ID:-$(date +%Y%m%d-%H%M%S)}
OUT="$ROOT/.artifacts/perf-$RUN_ID"
mkdir -p "$OUT"
TSV="$OUT/mediciones.tsv"
SHA=$(git -C "$ROOT" rev-parse --short=12 HEAD 2>/dev/null || echo NA)
DIRTY=$(git -C "$ROOT" status --porcelain 2>/dev/null | wc -l | tr -d ' ')
[ -s "$TSV" ] || printf 'sha\tfecha_utc\tmedicion\tcache\trep\tcomando\texit\ttests\tfallos\tsegundos\tmaxrss_kb\thttp\n' > "$TSV"

# URL administrativa: postgres(ql)://[usuario:clave@]host[:puerto]/db[?params]
PGURL=${SIU_BENCH_PG_URL:-postgres://siu_test:siu_test_local@127.0.0.1:55432/postgres}
if [[ "$PGURL" =~ ^postgres(ql)?://(([^:@/?]+)(:([^@/?]*))?@)?([^/?]+)(/([^?]*))?(\?(.*))?$ ]]; then
  PG_USER=${SIU_BENCH_PG_USER:-${BASH_REMATCH[3]:-siu_test}}
  PG_PASSWORD=${SIU_BENCH_PG_PASSWORD:-${BASH_REMATCH[5]:-siu_test_local}}
  PG_HOSTPORT=${BASH_REMATCH[6]}
  PG_DB=${SIU_BENCH_PG_DB:-${BASH_REMATCH[8]:-postgres}}
  PG_PARAMS=${BASH_REMATCH[10]:-}
  PG_HOST=${PG_HOSTPORT%%:*}
  PG_PORT=${PG_HOSTPORT##*:}
  [[ "$PG_HOSTPORT" == *:* ]] || PG_PORT=5432
else
  echo "ERROR: SIU_BENCH_PG_URL malformada: se espera postgres(ql)://[user:pass@]host[:port]/db" >&2
  exit 2
fi
# JDBC NO admite user:pass@ delante del host: host/puerto/db van en la URL y credenciales en propiedades aparte.
JDBC_URL="jdbc:postgresql://$PG_HOST:$PG_PORT/$PG_DB${PG_PARAMS:+?$PG_PARAMS}"

export SIU_TEST_DB_ADMIN_URL="$PGURL"
export SIU_RUN_ID="perf${RUN_ID//[^a-zA-Z0-9]/}"
export DB_POOL_MAX DB_IDLE_TIMEOUT_MS

# Una fila por repeticion: sha, fecha UTC, escenario, cache, rep, comando, exit, tests, fallos, segundos, maxRSS, HTTP.
redactar() { # nunca registrar credenciales en el TSV ni en pantalla
  printf '%s' "$1" | sed -E 's#(postgres(ql)?://|jdbc:postgresql://)[^/@[:space:]]+@#\1***@#g; s#(SIU_BENCH_PG_PASSWORD=|SPRING_DATASOURCE_PASSWORD=)[^[:space:]]+#\1***#g'
}
row() { # <medicion> <cache> <rep> <comando> <exit> <tests> <fallos> <segundos> <rss> <http>
  local cmd; cmd=$(redactar "$4" | tr '\t\n' '  ')
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' \
    "$SHA" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "$3" "$cmd" \
    "$5" "$6" "$7" "$8" "$9" "${10}" >> "$TSV"
  echo "[$1 $2 #$3] ${8}s rss=${9}KB exit=$5 tests=$6 fallos=$7 http=${10}"
}
# run <medicion> <cache> <rep> <dir> <cmd...>: cronometro + max RSS (/usr/bin/time -v). Exit real del comando.
run() {
  local name=$1 cache=$2 rep=$3 dir=$4; shift 4
  local -a cmd=("$@")
  local cmdstr="$*" log="$OUT/$name-$cache-$rep" t0 t1 rc sec rss
  t0=$(date +%s.%N)
  (cd "$dir" && /usr/bin/time -v -o "$log.time" "${cmd[@]}" >"$log.log" 2>&1); rc=$?
  t1=$(date +%s.%N)
  sec=$(awk -v a="$t0" -v b="$t1" 'BEGIN{printf "%.2f", b-a}')
  rss=$(awk '/Maximum resident/{print $6}' "$log.time" 2>/dev/null); rss=${rss:-NA}
  RUN_TESTS=NA; RUN_FALLOS=NA
  run_post "$log" "$cmdstr" "$rc" "$sec" "$rss"
}
run_post() {
  local log=$1 cmdstr=$2 rc=$3 sec=$4 rss=$5
  if [ -n "${POST:-}" ]; then "$POST" "$log"; fi
  row "$CURRENT_NAME" "$CURRENT_CACHE" "$CURRENT_REP" "$cmdstr" "$rc" "$RUN_TESTS" "$RUN_FALLOS" "$sec" "$rss" NA
}
post_vitest() { # cuenta desde el JSON de vitest
  local j="$1.json"
  if [ -s "$j" ]; then
    RUN_TESTS=$(jq -r '.numTotalTests // "NA"' "$j" 2>/dev/null)
    RUN_FALLOS=$(jq -r '.numFailedTests // "NA"' "$j" 2>/dev/null)
  fi
}
post_surefire() { # suma tests/fallos de surefire+failsafe (XML) del target actual
  local d="$ROOT/backend/target" x
  x=$(cat "$d"/surefire-reports/TEST-*.xml "$d"/failsafe-reports/TEST-*.xml 2>/dev/null)
  RUN_TESTS=$(printf '%s\n' "$x" | grep -o '<testsuite [^>]*' | grep -o ' tests="[0-9]*"' | awk -F'"' '{s+=$2} END{print s+0}')
  RUN_FALLOS=$(printf '%s\n' "$x" | grep -o '<testsuite [^>]*' | grep -oE ' (failures|errors)="[0-9]*"' | awk -F'"' '{s+=$2} END{print s+0}')
}
# warmup <escenario> <dir> <cmd...>: ejecuta una vez sin cronometrar ni registrar (rep 0 = fuera de medicion).
warmup() {
  local name=$1 dir=$2; shift 2
  local log="$OUT/warmup-$name.log"
  echo "[warmup $name] fuera de medicion"
  (cd "$dir" && "$@") >"$log" 2>&1 || echo "AVISO: warmup $name fallo (ver $log)"
}
# pg_release: termina conexiones colgadas de las bases de este RUN_ID (siu_perf...).
# pool acotado + idle corto evitan agotar PG; esto libera lo que quede entre repeticiones.
pg_release() {
  # shellcheck disable=SC2016 # el script JS se pasa literal; las variables llegan por entorno
  # cwd=backend-node para que require("pg") resuelva el modulo instalado del runner
  (cd "$ROOT/backend-node" && SIU_BENCH_CLEAN_URL="$SIU_TEST_DB_ADMIN_URL" SIU_BENCH_CLEAN_PREFIX="siu_${SIU_RUN_ID,,}_%" \
    node -e '
      const { Client } = require("pg");
      (async () => {
        const c = new Client({ connectionString: process.env.SIU_BENCH_CLEAN_URL, connectionTimeoutMillis: 3000 });
        try {
          await c.connect();
          await c.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname LIKE $1 AND pid <> pg_backend_pid()", [process.env.SIU_BENCH_CLEAN_PREFIX]);
        } catch (e) {
          console.error("AVISO pg_release: " + e.message);
        } finally {
          try { await c.end(); } catch { /* conexion ya cerrada */ }
        }
      })();
    ' >/dev/null 2>&1 || echo "AVISO: no se pudieron liberar conexiones PG"
  )
}
# arranque <medicion> <cache> <rep> <puerto> <health> <dir> <cmd-de-arranque...>
# rep=0 indica warmup (no se registra). Se mide hasta HTTP 200; exit=0 solo si curl termina bien y responde 200.
arranque() {
  local name=$1 cache=$2 rep=$3 port=$4 health=$5 dir=$6; shift 6
  local -a cmd=("$@")
  local cmdstr="$*" lg="$OUT/$name-$cache-$rep" t0 t1 pid rss http curlrc rc
  t0=$(date +%s.%N)
  (cd "$dir" && exec "${cmd[@]}") >"$lg.log" 2>&1 & pid=$!
  # espera por reintento sin sleep: curl reintenta conexion rechazada, tope 180 s
  http=$(curl -s -o /dev/null -w '%{http_code}' --retry 100000 --retry-connrefused --retry-delay 0 --max-time 180 "http://127.0.0.1:$port$health"); curlrc=$?
  t1=$(date +%s.%N)
  rss=$(awk '/VmHWM/{print $2}' "/proc/$pid/status" 2>/dev/null); rss=${rss:-NA}
  kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null
  rc=0; if (( curlrc != 0 )) || [[ "$http" != 200 ]]; then rc=1; fi
  if (( rep > 0 )); then
    row "$name" "$cache" "$rep" "$cmdstr" "$rc" NA NA \
      "$(awk -v a="$t0" -v b="$t1" 'BEGIN{printf "%.2f", b-a}')" "$rss" "${http:-NA}"
  fi
  pg_release
}
resumen() { # mediana y rango por medicion/cache, a partir de las filas measures (rep >= 1)
  local dst="$OUT/resumen.tsv"
  {
    printf 'medicion\tcache\tn\tmediana_seg\tmin_seg\tmax_seg\trango_seg\tmediana_rss_kb\tmin_rss_kb\tmax_rss_kb\tfallos_totales\texits_no_cero\n'
    awk -F'\t' '
      function stats(v,   i,j,t,c) {
        c = split(v, A, " ")
        for (i=2; i<=c; i++) { t=A[i]; j=i-1; while (j>=1 && (A[j]+0)>(t+0)) { A[j+1]=A[j]; j-- } A[j+1]=t }
        return c
      }
      NR>1 && $5+0>=1 {
        k=$3 "\t" $4
        n[k]++; s[k]=s[k] " " $10
        if ($11 != "NA") r[k]=r[k] " " $11
        f[k]+=($9 ~ /^[0-9]+$/ ? $9 : 0)
        e[k]+=($7 != 0 ? 1 : 0)
      }
      END {
        for (k in n) {
          c=stats(s[k])
          med=(c%2 ? A[(c+1)/2] : sprintf("%.2f", (A[c/2]+A[c/2+1])/2))
          printf "%s\t%d\t%.2f\t%.2f\t%.2f\t%.2f\t", k, n[k], med, A[1]+0, A[c]+0, (A[c]-A[1])
          cr=stats(r[k])
          if (cr>0) {
            rmed=(cr%2 ? A[(cr+1)/2] : sprintf("%.0f", (A[cr/2]+A[cr/2+1])/2))
            printf "%.0f\t%.0f\t%.0f", rmed, A[1]+0, A[cr]+0
          } else printf "NA\tNA\tNA"
          printf "\t%d\t%d\n", f[k], e[k]
        }
      }
    ' "$TSV" | sort -t$'\t' -k1,1 -k2,2
  } > "$dst"
  echo "Resumen (mediana/rango): $dst — sin afirmacion de mejora sin baseline comparable"
}
node_side() {
  local B="$ROOT/backend-node" cache r
  warmup node-tsc "$B" npx tsc --version
  warmup node-vitest "$B" npx vitest run --maxWorkers=1 --minWorkers=1 tests/platform/config.test.ts
  pg_release
  (cd "$B" && npx tsc -p tsconfig.build.json) >"$OUT/node-build.log" 2>&1 || echo "AVISO: build dist fallo"
  for cache in cold warm; do
    for r in $(seq "$WARMUP"); do
      arranque node-arranque-health "$cache" 0 18181 /api/demo/v1/health "$B" \
        env PORT=18181 DATABASE_URL="$PGURL" DB_POOL_MAX="$DB_POOL_MAX" node dist/main.js
    done
    for r in $(seq "$REPS"); do
      [ "$cache" = cold ] && find "$B" -maxdepth 2 -name '*.tsbuildinfo' -delete
      CURRENT_NAME=node-tsc CURRENT_CACHE=$cache CURRENT_REP=$r \
        POST='' run node-tsc "$cache" "$r" "$B" npx tsc --noEmit -p tsconfig.json
    done
    for r in $(seq "$REPS"); do
      [ "$cache" = cold ] && rm -rf "$B/node_modules/.vite"
      CURRENT_NAME=node-vitest-backend CURRENT_CACHE=$cache CURRENT_REP=$r \
        POST=post_vitest run node-vitest-backend "$cache" "$r" "$B" \
        npx vitest run --maxWorkers="$VITEST_WORKERS" --minWorkers=1 \
          --reporter=default --reporter=json --outputFile.json="$OUT/node-vitest-$cache-$r.json"
      pg_release
    done
    for r in $(seq "$REPS"); do
      arranque node-arranque-health "$cache" "$r" 18181 /api/demo/v1/health "$B" \
        env PORT=18181 DATABASE_URL="$PGURL" DB_POOL_MAX="$DB_POOL_MAX" node dist/main.js
    done
  done
}
java_side() {
  local B="$ROOT/backend" cache r
  export JAVA_HOME="$JDK" PATH="$JDK/bin:$PATH"
  warmup java-mvn-compile "$B" ./mvnw -B -ntp -q validate
  warmup java-mvn-verify "$B" ./mvnw -B -ntp -q -DskipTests test-compile
  (cd "$B" && ./mvnw -B -ntp -DskipTests package) >"$OUT/java-package.log" 2>&1 || echo "AVISO: package fallo"
  local jar='' candidato
  for candidato in "$B"/target/*-SNAPSHOT.jar; do
    [[ -f "$candidato" && "$candidato" != *original* ]] && { jar=$candidato; break; }
  done
  warmup java-arranque "$B" "$JDK/bin/java" -version
  for cache in cold warm; do
    if [[ -n "$jar" && -f "$jar" ]]; then
      for r in $(seq "$WARMUP"); do
        arranque java-arranque-health "$cache" 0 18182 /actuator/health "$B" \
          env SERVER_PORT=18182 SPRING_DATASOURCE_URL="$JDBC_URL" \
            SPRING_DATASOURCE_USERNAME="$PG_USER" SPRING_DATASOURCE_PASSWORD="$PG_PASSWORD" \
            SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE="$JAVA_POOL_MAX" \
            "$JDK/bin/java" -jar "$jar"
      done
    fi
    for r in $(seq "$REPS"); do
      local -a goal=(compile); [ "$cache" = cold ] && goal=(clean compile)
      CURRENT_NAME=java-mvn-compile CURRENT_CACHE=$cache CURRENT_REP=$r \
        POST='' run java-mvn-compile "$cache" "$r" "$B" ./mvnw -B -ntp "${goal[@]}"
    done
    for r in $(seq "$REPS"); do
      local -a goal=(verify); [ "$cache" = cold ] && goal=(clean verify)
      CURRENT_NAME=java-mvn-verify CURRENT_CACHE=$cache CURRENT_REP=$r \
        POST=post_surefire run java-mvn-verify "$cache" "$r" "$B" ./mvnw -B -ntp "${goal[@]}"
    done
    if [[ -z "$jar" || ! -f "$jar" ]]; then
      echo "ERROR: jar no encontrado; se registran filas java-arranque con exit=127"
      for r in $(seq "$REPS"); do
        row java-arranque-health "$cache" "$r" "java -jar <jar no encontrado>" 127 NA NA NA NA NA
      done
    else
      for r in $(seq "$REPS"); do
        arranque java-arranque-health "$cache" "$r" 18182 /actuator/health "$B" \
          env SERVER_PORT=18182 SPRING_DATASOURCE_URL="$JDBC_URL" \
            SPRING_DATASOURCE_USERNAME="$PG_USER" SPRING_DATASOURCE_PASSWORD="$PG_PASSWORD" \
            SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE="$JAVA_POOL_MAX" \
            "$JDK/bin/java" -jar "$jar"
      done
    fi
  done
}
JDK=${JAVA25_HOME:-}
if [[ -z "$JDK" ]]; then
  for candidato in "$HOME"/.sdkman/candidates/java/25*/; do
    [[ -d "$candidato" ]] && { JDK=${candidato%/}; break; }
  done
fi
case "$WHAT" in
  node) node_side ;;
  java) java_side ;;
  all)  node_side; java_side ;;
  *) echo "Uso: $0 [node|java|all]" >&2; exit 2 ;;
esac
resumen
echo "RUN_ID=$RUN_ID SHA=$SHA dirty=$DIRTY OUT=$OUT REPS=$REPS WARMUP=$WARMUP"
