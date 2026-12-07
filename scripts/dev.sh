#!/usr/bin/env bash
# Entrada unica de build, test, demo y estado. Ver docs/DEVELOPMENT.md.
# Reglas: UN solo owner pesado a la vez. Lock global en SIU_HEAVY_LOCK (default <git-common-dir>/siu-heavy.lock),
# compartido con Makefile, test-db.sh y upgrade-historico-test.sh; si no se puede tomar, falla cerrado (exit 76).
# Un gate solo queda PASS con exit 0 + reporte legible + tests > 0 + 0 fallos (ver judge).
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 70
ART="$ROOT/.artifacts"
SIU_HEAVY_LOCK="${SIU_HEAVY_LOCK:-}"              # unica ruta inyectable; compartida por los cuatro entrypoints
SIU_HEAVY_LOCK_TIMEOUT="${SIU_HEAVY_LOCK_TIMEOUT:-5}"  # segundos; sin espera indefinida
MIN_GB="${MIN_GB:-12}"          # espacio libre minimo en / y en el volumen del repo
KEEP_LOGS="${KEEP_LOGS:-3}"     # logs sueltos conservados por tipo (legado)
KEEP_RUNS="${KEEP_RUNS:-20}"    # run-dirs conservados en .artifacts/runs
GATES="backend frontend e2e"

die() { echo "dev.sh: $*" >&2; exit 2; }
free_gb() { df -Pk "$1" | awk 'NR==2{printf "%d", $4/1024/1024}'; }
git_sha() { git -C "$ROOT" rev-parse HEAD 2>/dev/null || echo none; }
git_dirty() { git -C "$ROOT" status --porcelain 2>/dev/null | wc -l | tr -d ' '; }
# Valor de configuracion con la misma precedencia que compose: entorno > .env > default.
env_de() { local v="${!1:-}"; [ -n "$v" ] || v=$(grep -E "^$1=" "$ROOT/.env" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"'\''\r'); echo "${v:-$2}"; }
# Hash del arbol frontend/ (sin node_modules ni dist): cambia si cambia cualquier fuente o lockfile.
frontend_hash() {
  (cd "$ROOT" && find frontend \( -name node_modules -o -name dist \) -prune -o -type f -print0 \
    | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -c1-16)
}

# Protegido = nunca se borra: corridas baseline/latest y cualquier run-dir con archivo .lease.
run_protegido() {  # <run-dir>
  case "$(basename "$1")" in baseline*|latest*) return 0 ;; esac
  [ -e "$1/.lease" ]
}

clean_candidates() {  # UNICA fuente de la lista a borrar (clean_light y clean-safe usan esta misma)
  # nunca: frontend/dist (lo usa el gate e2e), runs protegidos, docker prune, volumenes.
  local t d
  for t in backend frontend toba; do
    ls -1t "$ART/$t"-*.log 2>/dev/null | tail -n +$((KEEP_LOGS+1))
  done
  while IFS= read -r d; do
    [ -n "$d" ] || continue
    run_protegido "$d" || printf '%s\n' "$d"
  done < <(ls -1dt "$ART"/runs/*/ 2>/dev/null | sed 's:/$::' | tail -n +$((KEEP_RUNS+1)))
  for d in "$ROOT/e2e/test-results" "$ART/screens/tmp"; do
    [ -e "$d" ] && printf '%s\n' "$d"
  done
  return 0
}

clean_run() {  # clean_run apply|dry: aplica o solo lista (dry-run)
  local mode="$1" p n=0
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    n=$((n+1))
    if [ "$mode" = apply ]; then rm -rf -- "$p"; else echo "  borraria: $p"; fi
  done < <(clean_candidates)
  [ "$mode" = apply ] && echo "[clean] borrados $n" || echo "[clean-safe] dry-run: $n candidatos (usa --apply para borrar)"
  return 0
}

clean_light() {  # solo cosas regenerables y propias del proyecto; nunca docker prune
  clean_run apply >/dev/null
}

guard() {  # aborta si falta disco; limpia solo lo propio antes
  local p
  for p in / "$ROOT"; do
    if [ "$(free_gb "$p")" -lt "$MIN_GB" ]; then
      echo "[guard] poco espacio en $p ($(free_gb "$p")G < ${MIN_GB}G): limpieza liviana" >&2
      clean_light
      [ "$(free_gb "$p")" -ge "$MIN_GB" ] || { echo "[guard] ABORTO: libera espacio en $p (no borro datos ajenos)" >&2; exit 75; }
    fi
  done
}

heavy_lock_path() {  # lock REPO-GLOBAL: SIU_HEAVY_LOCK o <git-common-dir>/siu-heavy.lock (shared worktrees)
  local common
  [ -n "$SIU_HEAVY_LOCK" ] && { printf '%s\n' "$SIU_HEAVY_LOCK"; return 0; }
  common=$(git -C "$ROOT" rev-parse --git-common-dir 2>/dev/null) || common=""
  case "$common" in
    "") printf '%s\n' "$ART/heavy.lock" ;;
    /*) printf '%s\n' "$common/siu-heavy.lock" ;;
    *)  printf '%s\n' "$ROOT/$common/siu-heavy.lock" ;;
  esac
}

heavy_lock() {  # un solo owner pesado; se toma PRIMERO (antes de guard, clean, recursos y compose)
  [ "${DEV_HEAVY_HELD:-0}" = 1 ] && return 0  # reentrante: el owner ya tiene el lock
  local lock; lock=$(heavy_lock_path)
  if ! command -v flock >/dev/null 2>&1; then echo "[lock] falta flock; no se ejecuta nada pesado (exit 76)" >&2; exit 76; fi
  if [[ ! "$SIU_HEAVY_LOCK_TIMEOUT" =~ ^[0-9]+$ ]] || [ "$SIU_HEAVY_LOCK_TIMEOUT" -le 0 ]; then
    echo "[lock] SIU_HEAVY_LOCK_TIMEOUT debe ser un entero positivo (exit 76)" >&2; exit 76
  fi
  mkdir -p "$(dirname "$lock")" "$ART" 2>/dev/null || { echo "[lock] no se pudo crear el directorio de $lock (exit 76)" >&2; exit 76; }
  if ! : >>"$lock" 2>/dev/null; then echo "[lock] lock no escribible: $lock (exit 76)" >&2; exit 76; fi
  exec 9>>"$lock"
  if ! flock -w "$SIU_HEAVY_LOCK_TIMEOUT" 9; then
    echo "[lock] no se pudo tomar $lock en ${SIU_HEAVY_LOCK_TIMEOUT}s; otro owner pesado activo; no se espera ni se borra (exit 76)" >&2
    exit 76
  fi
  export DEV_HEAVY_HELD=1
}

new_run_id() {  # <gate>: id unico por gate. RUN_BASE (run_all) o RUN_ID del entorno -> <base>-<gate>
  local base="${RUN_BASE:-${RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)-$$}}" rid
  rid=$(printf '%s-%s' "$base" "$1" | tr -cd 'A-Za-z0-9_-')
  [ -n "$rid" ] || die "RUN_ID vacio tras sanitizar"
  printf '%s' "$rid"
}

export_run_env() {  # puertos y proyecto compose propios del run (no pisan el stack demo de .env)
  local off
  off=$(( $(printf '%s' "$1" | cksum | cut -d' ' -f1) % 100 ))
  export RUN_ID="$1"
  export COMPOSE_PROJECT_NAME="siu-dev-$(printf '%s' "$1" | tr 'A-Z' 'a-z')"
  export DEMO_WEB_PORT=$((8300 + off)) DEMO_APP_PORT=$((9300 + off)) DEMO_DB_PORT=$((56100 + off))
  # volumen propio del run: el compose usa un nombre fijo (siu-demo-db) que el stack demo ya tiene con otro historial Flyway
  export DEMO_DB_VOLUME="siu-dev-$(printf '%s' "$1" | tr 'A-Z' 'a-z')-db"
  # stack descartable de gates: la suite E2E hace muchos logins reales (workers x viewports) y agotaba el
  # limitador (429 determinista en clon limpio). El demo y produccion mantienen 20/usuario y 30/IP; el
  # limitador se prueba por separado en backend (tests de acceso) con sus propios limites.
  export DEMO_ACCESO_LOGIN_POR_IP="${DEMO_ACCESO_LOGIN_POR_IP:-100000}" DEMO_ACCESO_LOGIN_POR_USUARIO="${DEMO_ACCESO_LOGIN_POR_USUARIO:-100000}"
}

summarize() {  # imprime solo el resumen; el log completo queda en el run-dir
  local log="$1" rc="$2"
  rg -N 'Tests run:.*Fail|BUILD|ERROR\] +[A-Za-z.]+(Test|IT)|passed|failed' "$log" 2>/dev/null | tail -15 || true
  echo "log: $log (exit=$rc)"
}

# ---- lectura de reportes -------------------------------------------------------

xml_attr() {  # <tag> <attr> -> valor numerico o 0
  local v
  v=$(printf '%s\n' "$1" | grep -o " $2=\"[0-9]*\"" | head -1 | grep -o '[0-9]*')
  echo "${v:-0}"
}

junit_totals() {  # <files...> -> "tests failures errors skipped files"
  local f h t=0 fl=0 e=0 s=0 n=0
  for f in "$@"; do
    [ -f "$f" ] || continue
    n=$((n+1))
    h=$(grep -m1 -o -E '<testsuites?[ >][^>]*' "$f" 2>/dev/null | head -1)
    t=$((t + $(xml_attr "$h" tests)))
    fl=$((fl + $(xml_attr "$h" failures)))
    e=$((e + $(xml_attr "$h" errors)))
    s=$((s + $(xml_attr "$h" skipped)))
  done
  echo "$t $fl $e $s $n"
}

vitest_totals() {  # <json> -> "tests failures errors skipped files"
  if [ -f "$1" ] && jq -e 'type=="object"' "$1" >/dev/null 2>&1; then
    # fallos = tests fallidos; errores = suites fallidas (o success=false sin causa contada); skipped = pending + todo reales
    jq -r '"\(.numTotalTests // 0) \(.numFailedTests // 0) \((.numFailedTestSuites // 0) + (if .success == false and (.numFailedTests // 0) == 0 and (.numFailedTestSuites // 0) == 0 then 1 else 0 end)) \((.numPendingTests // 0) + (.numTodoTests // 0)) \((.testResults // []) | length)"' "$1"
  else
    echo "0 0 0 0 0"
  fi
}

judge() {  # <rc> <tests> <failures> <errors> <files> <mode> -> VERDICT, REASON
  local rc="$1" t="$2" f="$3" e="$4" n="$5" mode="$6"
  if [ "$mode" = none ]; then
    if [ "$rc" -eq 0 ]; then VERDICT=PASS; REASON="exit=0 (sin reporte: solo exit)"; else VERDICT=FAIL; REASON="exit=$rc"; fi
    return
  fi
  if [ "$rc" -ne 0 ]; then VERDICT=FAIL; REASON="exit=$rc"
  elif [ "$n" -eq 0 ]; then VERDICT=FAIL; REASON="sin reporte"
  elif [ "$t" -eq 0 ]; then VERDICT=FAIL; REASON="cero tests"
  elif [ $((f + e)) -gt 0 ]; then VERDICT=FAIL; REASON="fallos=$f errores=$e"
  else VERDICT=PASS; REASON="tests=$t"
  fi
}

# ---- gates ---------------------------------------------------------------------

fake_run() {  # <rdir>: productor de reportes para pruebas DX (solo con DEV_SH_FAKE=1)
  [ "${DEV_SH_FAKE:-0}" = 1 ] || die "_fake requiere DEV_SH_FAKE=1"
  sleep "${FAKE_SLEEP:-0}"
  case "${FAKE_REPORT:-ok}" in
    ok) printf '<?xml version="1.0"?>\n<testsuite name="fake" tests="%s" failures="%s" errors="0" skipped="0"></testsuite>\n' \
          "${FAKE_TESTS:-3}" "${FAKE_FAIL:-0}" > "$1/fake-junit.xml" ;;
    corrupt) printf '<testsuite tests=\n' > "$1/fake-junit.xml" ;;
    missing) ;;
  esac
  return "${FAKE_RC:-0}"
}

run_gate() {  # run_gate <gate>: deja run-dir, <gate>.json y gates/<gate>.json; devuelve 0 solo en PASS
  local gate="$1" rid rdir log cmd rc=0 t0 t1 mode=junit rglob="" tot tests fails errs skips files dirty sha0
  local TOBA_DIR="${TOBA:-$ROOT/../siu-toba-modern}"
  case "$gate" in backend|frontend|e2e|compat|toba|benchmark|fake) ;; *) die "gate desconocido: $gate";; esac
  [ "$gate" != fake ] || [ "${DEV_SH_FAKE:-0}" = 1 ] || die "gate fake requiere DEV_SH_FAKE=1"
  heavy_lock   # PRIMERO: lock global antes de guard, clean, recursos y compose
  rid=$(new_run_id "$gate")
  LAST_RID="$rid"
  rdir="$ART/runs/$rid"
  mkdir -p "$ART/runs" && mkdir "$rdir" 2>/dev/null || die "run-id $rid ya existe; usa otro RUN_ID"
  export_run_env "$rid"
  export RUN_DIR="$rdir"
  log="$rdir/$gate.log"
  guard
  t0=$(date +%s); sha0=$(git_sha); dirty=$(git_dirty)
  case "$gate" in
    backend)
      rglob="$ROOT/backend/target/surefire-reports/TEST-*.xml $ROOT/backend/target/failsafe-reports/TEST-*.xml"
      cmd="rm -rf backend/target/surefire-reports backend/target/failsafe-reports; cd backend && ./mvnw -B -ntp ${T:+-Dtest='$T' -Dsurefire.failIfNoSpecifiedTests=false} verify";;
    compat)
      rglob="$ROOT/backend/target/surefire-reports/TEST-*.xml $ROOT/backend/target/failsafe-reports/TEST-*.xml"
      cmd="rm -rf backend/target/surefire-reports backend/target/failsafe-reports; cd backend && ./mvnw -B -ntp -Dtest='*Compat*,*Toba*' -Dsurefire.failIfNoSpecifiedTests=true verify";;
    frontend)
      mode=vitest; rglob="$rdir/vitest.json"
      cmd="cd frontend && npm ci --no-audit --no-fund && npx tsc -b && npx vite build && npx vitest run --reporter=default --reporter=json --outputFile.json='$rdir/vitest.json'";;
    e2e)
      # JUnit propio del run (E2E_JUNIT_FILE lo lee e2e/playwright.config.ts): nunca un .artifacts/e2e/junit.xml compartido.
      rglob="$rdir/e2e-junit.xml"
      # El stack se reconstruye con el hash del arbol frontend/ y el contenedor web debe llevar ese mismo label.
      export FRONTEND_TREE_HASH; FRONTEND_TREE_HASH=$(frontend_hash)
      cmd="docker compose -p '$COMPOSE_PROJECT_NAME' up -d --build --wait && bash '$ROOT/scripts/dev.sh' _check-bundle '$COMPOSE_PROJECT_NAME' '$FRONTEND_TREE_HASH' && (cd e2e && NODE_PATH='$ROOT/frontend/node_modules' E2E_BASE_URL='http://localhost:$DEMO_WEB_PORT' E2E_JUNIT_FILE='$rdir/e2e-junit.xml' npx playwright test); rc=\$?; docker compose -p '$COMPOSE_PROJECT_NAME' down --remove-orphans >/dev/null 2>&1; exit \$rc";;
    toba)
      # baseline.sh escribe SUMMARY.txt, no JUnit: sin reporte => FAIL hasta cablear el reporte
      rglob="$TOBA_DIR/modern/build/junit/*.xml"
      cmd="cd '$TOBA_DIR' && modern/scripts/baseline.sh ${V:-3.5.2}";;
    benchmark)
      mode=none; cmd="scripts/benchmark.sh";;
    fake)
      rglob="$rdir/fake-junit.xml"
      cmd="bash '$ROOT/scripts/dev.sh' _fake '$rdir'";;
  esac
  bash -c "$cmd" >"$log" 2>&1; rc=$?
  t1=$(date +%s)
  tot="0 0 0 0 0"
  case "$mode" in
    junit)  # $rglob se expande aqui a proposito (patrones)
      # shellcheck disable=SC2086
      tot=$(junit_totals $rglob) ;;
    vitest) tot=$(vitest_totals "$rglob") ;;
  esac
  read -r tests fails errs skips files <<<"$tot"
  judge "$rc" "$tests" "$fails" "$errs" "$files" "$mode"
  jq -nc --arg gate "$gate" --arg run "$rid" --arg sha "$sha0" --arg verdict "$VERDICT" --arg reason "$REASON" \
    --argjson exit "$rc" --argjson tests "$tests" --argjson failures "$fails" --argjson errors "$errs" \
    --argjson skips "$skips" --argjson reports "$files" --argjson dirty "$dirty" \
    --argjson started "$t0" --argjson ended "$t1" --arg log "$log" \
    '{gate:$gate, run_id:$run, sha:$sha, dirty:($dirty > 0), verdict:$verdict, reason:$reason, exit:$exit,
      tests:$tests, failures:$failures, errors:$errors, skipped:$skips, reports:$reports,
      started:$started, ended:$ended, log:$log}' > "$rdir/$gate.json"
  mkdir -p "$ART/gates" && cp -f "$rdir/$gate.json" "$ART/gates/$gate.json"
  clean_light
  summarize "$log" "$rc"
  echo "[$gate] $VERDICT ($REASON) run=$rid sha=${sha0:0:12} dirty=$dirty dur=$((t1 - t0))s"
  [ "$VERDICT" = PASS ]
}

run_all() {  # corre todos los gates aunque uno falle; resumen final; exit 1 si alguno no pasa
  local g rc=0 j v sha0 line
  local -a rows=()
  RUN_BASE="${RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)-$$}"
  export RUN_BASE
  for g in $GATES; do
    run_gate "$g" || rc=1
    j="$ART/runs/$LAST_RID/$g.json"
    if [ -f "$j" ] && jq -e 'has("verdict")' "$j" >/dev/null 2>&1; then
      v=$(jq -r '.verdict' "$j"); sha0=$(jq -r '.sha' "$j")
      line=$(printf '%-9s %-5s run=%s sha=%s tests=%s fallos=%s' "$g" "$v" "$LAST_RID" "${sha0:0:12}" \
        "$(jq -r '.tests' "$j")" "$(jq -r '.failures + .errors' "$j")")
    else
      line=$(printf '%-9s FAIL  run=%s (sin json: el gate no llego a reportar)' "$g" "$LAST_RID")
      rc=1
    fi
    rows+=("$line")
  done
  echo "== resumen verify (base=$RUN_BASE sha=$(git_sha | cut -c1-12) dirty=$(git_dirty)) =="
  printf '  %s\n' "${rows[@]}"
  if [ "$rc" -eq 0 ]; then echo "verify: PASS"; else echo "verify: FAIL"; fi
  return $rc
}

# ---- estado --------------------------------------------------------------------

gate_entry() {  # <gate> <head-sha> -> JSON con state: PASS|FAIL|STALE|DIRTY|NONE|CORRUPT
  local f="$ART/gates/$1.json"
  if [ ! -f "$f" ]; then jq -nc --arg g "$1" '{gate:$g, state:"NONE"}'; return; fi
  if ! jq -e 'type=="object" and has("sha") and has("verdict")' "$f" >/dev/null 2>&1; then
    jq -nc --arg g "$1" '{gate:$g, state:"CORRUPT"}'; return
  fi
  jq -c --arg head "$2" '. + {state: (if .sha != $head then "STALE" elif .dirty then "DIRTY" else .verdict end)}' "$f"
}

cmd_status() {
  local json=0 sha dirty br names g gates='[]'
  [ "${1:-}" = "--json" ] && json=1
  sha=$(git_sha); dirty=$(git_dirty)
  br=$(git -C "$ROOT" rev-parse --abbrev-ref HEAD 2>/dev/null || echo none)
  names=$({ for g in $GATES; do echo "$g"; done; [ -d "$ART/gates" ] && ls -1 "$ART/gates" | sed 's/\.json$//'; } | sort -u)
  while IFS= read -r g; do
    [ -n "$g" ] || continue
    gates=$(jq -c --argjson e "$(gate_entry "$g" "$sha")" '. + [$e]' <<<"$gates")
  done <<<"$names"
  if [ "$json" = 1 ]; then
    jq -nc --arg branch "$br" --arg sha "$sha" --argjson dirty "$dirty" --argjson free "$(free_gb "$ROOT")" \
      --argjson gates "$gates" '{branch:$branch, sha:$sha, dirty:$dirty, disk_free_gb:$free, gates:$gates}'
  else
    echo "branch $br  sha ${sha:0:12}  dirty $dirty  disco $(free_gb "$ROOT")G"
    jq -r '.[] | "  \(.gate)\t\(.state)\t\(.reason // "-")\trun=\(.run_id // "-")\tsha=\((.sha // "-") | .[0:12])"' <<<"$gates"
  fi
}

cmd_changed() {  # [--base REF] [--json]
  local base="" json=0 files a
  while [ $# -gt 0 ]; do
    case "$1" in
      --base) base="${2:-}"; shift 2 ;;
      --json) json=1; shift ;;
      *) die "opcion desconocida: $1" ;;
    esac
  done
  if [ -z "$base" ]; then
    for a in master main origin/master origin/main; do
      git -C "$ROOT" rev-parse -q --verify "$a" >/dev/null && { base=$a; break; }
    done
  fi
  if [ -n "$base" ]; then git -C "$ROOT" rev-parse -q --verify "$base" >/dev/null || die "base no existe: $base"; fi
  files=$({ [ -n "$base" ] && git -C "$ROOT" diff --name-only "$base"...HEAD; git -C "$ROOT" diff --name-only; git -C "$ROOT" diff --name-only --cached; git -C "$ROOT" ls-files -o --exclude-standard; } 2>/dev/null | sort -u)
  area_of() {
    case "$1" in
      backend/*) echo backend ;;
      frontend/*) echo frontend ;;
      e2e/*) echo e2e ;;
      contracts/*|docs/*) echo docs ;;
      scripts/*|Makefile|.claude/*|CLAUDE.md|.gitignore) echo tooling ;;
      deploy/*|docker-compose*.yml|.github/*|Dockerfile*|.dockerignore) echo infra ;;
      *) echo other ;;
    esac
  }
  if [ "$json" = 1 ]; then
    while IFS= read -r f; do [ -n "$f" ] && printf '%s\t%s\n' "$(area_of "$f")" "$f"; done <<<"$files" \
      | jq -Rn --arg base "${base:-none}" '[inputs | select(length>0) | split("\t") | {area:.[0], file:.[1]}] | {base:$base, files:.}'
  else
    echo "base: ${base:-none}"
    while IFS= read -r f; do [ -n "$f" ] && printf '%-10s %s\n' "$(area_of "$f")" "$f"; done <<<"$files" | sort
    echo "total: $(grep -c . <<<"$files" || true)"
  fi
}

cmd_doctor() {
  local bad=0 t
  for t in jq flock rg node npm; do
    if command -v "$t" >/dev/null 2>&1; then echo "ok    $t"; else echo "MISS  $t"; bad=1; fi
  done
  command -v docker >/dev/null 2>&1 && echo "ok    docker (opcional)" || echo "WARN  docker no instalado (necesario para integración/E2E)"
  if docker info >/dev/null 2>&1; then echo "ok    docker daemon"; else echo "WARN  docker daemon no responde (backend IT y e2e lo necesitan)"; fi
  if [ "$(free_gb "$ROOT")" -ge "$MIN_GB" ]; then echo "ok    disco $(free_gb "$ROOT")G >= ${MIN_GB}G"; else echo "MISS  disco $(free_gb "$ROOT")G < ${MIN_GB}G"; bad=1; fi
  [ -f "$ROOT/.env" ] && echo "ok    .env" || echo "WARN  .env falta: make env"
  [ -d "$ROOT/frontend/node_modules" ] && echo "ok    frontend/node_modules" || echo "WARN  frontend/node_modules falta: make bootstrap"
  local cpus ram_av ram_tot cap_cpu cap_ram cap lock
  cpus=$(nproc 2>/dev/null || echo 1)
  ram_av=$(awk '/^MemAvailable:/{printf "%d", $2/1024/1024}' /proc/meminfo 2>/dev/null); ram_av=${ram_av:-0}
  ram_tot=$(awk '/^MemTotal:/{printf "%d", $2/1024/1024}' /proc/meminfo 2>/dev/null); ram_tot=${ram_tot:-0}
  echo "info  cpu $cpus nucleos"
  if [ "$ram_av" -ge 4 ]; then echo "ok    ram disponible ${ram_av}G de ${ram_tot}G"; else echo "WARN  ram disponible ${ram_av}G de ${ram_tot}G (<4G: no lanzar builds)"; fi
  cap_cpu=$(( cpus / 4 )); [ "$cap_cpu" -ge 1 ] || cap_cpu=1
  cap_ram=$(( ram_av / 2 )); [ "$cap_ram" -ge 1 ] || cap_ram=1
  cap=$(( cap_cpu < cap_ram ? cap_cpu : cap_ram ))
  echo "info  tope de concurrencia sugerido: $cap workers de agente (min(CPU/4, RAM_disp/2G)); pesado: 1 (lock global)"
  lock=$(heavy_lock_path)
  mkdir -p "$(dirname "$lock")"
  if (exec 8>>"$lock"; flock -n 8) 2>/dev/null; then echo "ok    heavy.lock libre ($lock)"; else echo "WARN  heavy.lock ocupado (otro run pesado, repo-global)"; fi
  echo "sha   $(git_sha | cut -c1-12) dirty=$(git_dirty)"
  return $bad
}

cmd_install_demo() { cmd_bootstrap && cmd_demo; }
cmd_prod() { echo "prod: validar configuración real y desplegar según docs; no se realiza despliegue externo"; }
cmd_test() { (cd "$ROOT/backend-node" && npx vitest run); }
cmd_clean_temp() { find "$ART" -maxdepth 1 -type f -name 'tmp-*' -print; }

cmd_verify_batch() {  # [--sha SHA]... [--force]: un build por SHA; un solo owner del lock para todo el lote
  local head force=0 s sha want="" g
  while [ $# -gt 0 ]; do
    case "$1" in
      --sha)   want="$want $2"; shift 2 ;;
      --force) force=1; shift ;;
      *) die "opcion desconocida: $1" ;;
    esac
  done
  head=$(git_sha)
  for s in $want; do
    sha=$(git -C "$ROOT" rev-parse -q --verify "$s^{commit}" 2>/dev/null) || die "SHA no existe: $s"
    [ "$sha" = "$head" ] || die "verify-batch verifica HEAD (${head:0:12}); para $s usa un worktree en ese SHA"
  done
  if [ "$force" = 0 ]; then
    local todos=1
    for g in $GATES; do [ "$(gate_entry "$g" "$head" | jq -r '.state')" = PASS ] || todos=0; done
    if [ "$todos" = 1 ]; then echo "[batch] reuso: ${head:0:12} ya tiene PASS en $GATES (sin rebuild; --force para repetir)"; return 0; fi
  fi
  heavy_lock          # un solo owner del lock para todo el lote
  export DEV_HEAVY_HELD=1
  run_all
}

cmd_session_handoff() {  # delega en status, changed, logs y checkpoint: sin logica propia de estado
  echo "== session-handoff $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  cmd_status
  echo "-- cambios por area"
  cmd_changed | tail -n 25
  echo "-- ultimas corridas"
  cmd_logs | head -n 20
  echo "checkpoint: $(cmd_checkpoint)"
}

cmd_clean_safe() {  # [--apply]: dry-run por defecto; misma logica que clean_light
  local apply=0
  case "${1:-}" in
    "") ;;
    --apply) apply=1 ;;
    *) die "opcion desconocida: $1 (usa --apply)" ;;
  esac
  if [ "$apply" = 1 ]; then clean_run apply; else clean_run dry; fi
}

cmd_bootstrap() {
  local rc=0
  [ -f "$ROOT/.env" ] || { cp "$ROOT/.env.example" "$ROOT/.env" && echo "creado .env desde .env.example (valores sinteticos)"; }
  heavy_lock
  (cd "$ROOT/frontend" && npm ci --no-audit --no-fund) >"$ART/bootstrap.log" 2>&1 || rc=$?
  echo "bootstrap frontend exit=$rc log=$ART/bootstrap.log"
  return $rc
}

demo_ready() {  # B3-W01: comprueba /ready dentro de app; sin stacktrace ni credenciales
  local rc=0
  docker compose exec -T app node -e '
    fetch("http://127.0.0.1:" + (process.env.PORT || 8080) + "/api/demo/v1/health/ready")
      .then((r) => { if (!r.ok) { console.error("HTTP " + r.status); process.exit(1); } })
      .catch(() => { console.error("sin respuesta de /ready"); process.exit(1); });
  ' >/dev/null 2>&1 || rc=$?
  if [ "$rc" -ne 0 ]; then
    echo "demo: backend NO listo (/ready no respondio 200); no se ejecuta el seed." >&2
    echo "demo: diagnostico: docker compose logs --no-color migracion app" >&2
    echo "demo: tras corregir, reintenta: make demo" >&2
    return "$rc"
  fi
  echo "demo: /ready ok (esquema y migraciones verificados)"
}

cmd_demo() {  # build con hash del frontend: nunca se levanta un bundle viejo
  export FRONTEND_TREE_HASH; FRONTEND_TREE_HASH=$(frontend_hash)
  if ! docker compose up -d --build --wait --wait-timeout 300; then
    echo "demo: compose no alcanzo healthy/ready; no se ejecuta el seed." >&2
    echo "demo: diagnostico: docker compose logs --no-color migracion app" >&2
    return 1
  fi
  demo_ready || return 1
  bash "$ROOT/scripts/seed-demo.sh" || return 1
  cmd_demo_urls
}

cmd_demo_urls() {  # puertos y proyecto leidos de .env (o del entorno), no de defaults fijos
  echo "demo: proyecto $(env_de COMPOSE_PROJECT_NAME siu-demo) | web http://localhost:$(env_de DEMO_WEB_PORT 8088) | api http://localhost:$(env_de DEMO_APP_PORT 8080) | db 127.0.0.1:$(env_de DEMO_DB_PORT 55432) (no publicado)"
}

# Compara el label del contenedor web con el hash del arbol actual. Falla si el bundle no es el de este codigo.
cmd_check_bundle() {  # <proyecto> <hash>
  local proyecto="$1" esperado="$2" cid got
  cid=$(docker compose -p "$proyecto" ps -q web 2>/dev/null | head -n1)
  [ -n "$cid" ] || { echo "[bundle] no hay contenedor web en $proyecto" >&2; return 76; }
  got=$(docker inspect -f '{{index .Config.Labels "org.siu.frontend-tree"}}' "$cid" 2>/dev/null)
  if [ "$got" != "$esperado" ]; then
    echo "[bundle] BUNDLE VIEJO: web lleva frontend-tree=${got:-vacio}, el arbol es $esperado" >&2
    return 76
  fi
  echo "[bundle] ok: web frontend-tree=$esperado"
}

cmd_demo_down() {  # sin -v: nunca borra volumenes; solo el proyecto de este run o el demo
  if [ -n "${RUN_ID:-}" ]; then export_run_env "$RUN_ID"; docker compose -p "$COMPOSE_PROJECT_NAME" down --remove-orphans
  else docker compose down --remove-orphans; fi
}

cmd_quick() {
  local rc=0
  bash "$ROOT/scripts/dx/run-tests.sh" || rc=1
  cmd_changed | tail -1
  cmd_status | head -1
  return $rc
}

cmd_logs() {  # [RUN_ID]: sin argumento, las ultimas 5 corridas con exit real
  local rid="${1:-}" j r
  if [ -z "$rid" ]; then
    for r in $(ls -1t "$ART/runs" 2>/dev/null | head -5); do
      for j in "$ART/runs/$r"/*.json; do
        [ -f "$j" ] && jq -r '"\(.run_id)  \(.gate)  \(.verdict)  exit=\(.exit)  tests=\(.tests)  \(.reason)"' "$j"
      done
    done
  else
    [ -d "$ART/runs/$rid" ] || die "no existe run $rid"
    for j in "$ART/runs/$rid"/*.log; do echo "== $j"; tail -n 20 "$j"; done
    for j in "$ART/runs/$rid"/*.json; do [ -f "$j" ] && cat "$j"; done
  fi
}

cmd_checkpoint() {
  mkdir -p "$ART/checkpoints"
  local f="$ART/checkpoints/$(date -u +%Y%m%dT%H%M%SZ).json"
  cmd_status --json > "$f" && echo "$f"
}

usage() {
  cat <<H
uso: scripts/dev.sh <comando>
  status [--json]      rama, SHA, dirty, gates por SHA (PASS|FAIL|STALE|DIRTY|NONE|CORRUPT)
  changed [--base REF] [--json]   archivos cambiados por area (base por defecto: master)
  doctor               CPU, RAM, disco, docker, tope de concurrencia sugerido, estado del lock global
  bootstrap | quick | guard | logs [RUN_ID] | checkpoint | session-handoff
  clean-safe [--apply] dry-run por defecto (misma logica que clean); clean = clean-safe --apply
  verify-batch [--sha SHA] [--force]  un build por SHA, un owner del lock; reusa PASS del SHA si existe
  verify               backend + frontend + e2e (todos, exit 1 si alguno no pasa)
  verify-backend | verify-frontend | verify-e2e | compat (T=Clase para un test)
  backend | frontend | e2e | toba (V=3.5.2|3.4.3)
  benchmark            benchmarks/compare.sh: Java vs Node, 10/100/500 VU, 3-5 reps, umbral p95 +10%
  smoke                health de SMOKE_URLS y evidencia en .artifacts/<run-id>/
  collect-evidence <run_dir>   archiva y verifica otro run (sha256) en un run propio
  reproduce <run_dir>          verifica hashes y muestra start_sha/comando; no ejecuta nada
  demo | demo-down     stack demo (demo-down sin -v); demo-urls imprime puertos de .env; frontend-hash
                       hash del arbol frontend/ (build arg del web, label org.siu.frontend-tree)
  factory <plan|check-base|event|report|redgreen|pr-draft> fabrica D (CLI Node sin deps; docs/factory/README.md)
  Todo lo pesado: flock unico, guarda de disco (MIN_GB=$MIN_GB), run-id en .artifacts/runs/<id>/ (RUN_ID=...).
H
}

if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then  # sourceable para tests focales: no despacha al importar
case "${1:-help}" in
  status)           shift; cmd_status "$@" ;;
  changed)          shift; cmd_changed "$@" ;;
  doctor)           cmd_doctor ;;
  install-demo)     cmd_install_demo ;;
  prod)             cmd_prod ;;
  test)             cmd_test ;;
  clean-temp)       cmd_clean_temp ;;
  bootstrap)        cmd_bootstrap ;;
  quick)            cmd_quick ;;
  clean)            clean_run dry ;;
  clean-safe)       shift; cmd_clean_safe "$@" ;;
  guard)            guard; echo "disco ok" ;;
  logs)             shift; cmd_logs "$@" ;;
  checkpoint)       cmd_checkpoint ;;
  session-handoff)  cmd_session_handoff ;;
  verify-batch)     shift; cmd_verify_batch "$@" ;;
  demo)             cmd_demo ;;
  demo-down)        cmd_demo_down ;;
  backend|verify-backend)     run_gate backend ;;
  frontend|verify-frontend)   run_gate frontend ;;
  e2e|verify-e2e)             run_gate e2e ;;
  compat)           run_gate compat ;;
  toba)             run_gate toba ;;
  benchmark)        shift; heavy_lock; exec "$ROOT/benchmarks/compare.sh" "$@" ;;
  smoke)            shift; exec "$ROOT/scripts/evidence/run.sh" smoke "$@" ;;
  collect-evidence) shift; exec "$ROOT/scripts/evidence/run.sh" collect "$@" ;;
  reproduce)        shift; exec "$ROOT/scripts/evidence/run.sh" reproduce "$@" ;;
  frontend-hash)    frontend_hash ;;
  demo-urls)        cmd_demo_urls ;;
  factory)          shift; exec node "$ROOT/scripts/factory/cli.mts" "$@" ;;  # fabrica D: plan|check-base|event|report|redgreen|pr-draft
  _check-bundle)    shift; cmd_check_bundle "$@" ;;
  _demo-ready)      demo_ready ;;
  fake)             run_gate fake ;;
  verify|all)       run_all ;;
  _fake)            fake_run "${2:?}" ;;
  help|-h|--help)   usage ;;
  *)                usage; exit 2 ;;
esac
fi
