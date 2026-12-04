#!/usr/bin/env bash
# Logica unica de evidencia inmutable por run (run_id), usada por scripts/dev.sh
# (subcomandos smoke, collect-evidence, reproduce) y por benchmarks/compare.sh.
#
# Layout de cada run:  .artifacts/<run-id>/
#   start.json        SHA base, dirty, host, comando (escrito una vez al crear)
#   events.jsonl      una linea JSON por evento, seq 1..n, append-only
#   logs/ reports/ screenshots/   salidas del run
#   manifest.json     cierre: exit real, fin, conteo de eventos (escrito una vez)
#   sha256sums.txt    hash de todo lo anterior (escrito al cerrar; nunca se regenera)
# Al cerrar el run se quitan permisos de escritura: no se sobrescribe evidencia.
#
# Uso:
#   scripts/evidence/run.sh new <kind>                  -> imprime el directorio del run
#   scripts/evidence/run.sh event <run_dir> <type> <outcome> [detalle]
#   scripts/evidence/run.sh finalize <run_dir> <exit_code>
#   scripts/evidence/run.sh verify <run_dir>            -> sha256sum -c + manifest
#   scripts/evidence/run.sh smoke                       -> health de SMOKE_URLS
#   scripts/evidence/run.sh collect <run_dir>           -> run nuevo que archiva y verifica otro run
#   scripts/evidence/run.sh reproduce <run_dir>         -> verifica y muestra comando/SHA; NO ejecuta nada
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ART="${EVIDENCE_ART:-$ROOT/.artifacts}"

die() { echo "evidence: $*" >&2; exit 2; }
need() { command -v "$1" >/dev/null 2>&1 || die "falta la herramienta '$1'"; }
utc_now() { date -u +%Y-%m-%dT%H:%M:%SZ; }

new_run() {  # new_run <kind>; imprime el run_dir
  local kind="${1:-}"
  [[ "$kind" =~ ^[a-z][a-z0-9-]{0,30}$ ]] || die "kind invalido: '$kind'"
  need jq; need sha256sum
  local id dir sha dirty
  id="$(date -u +%Y%m%dT%H%M%SZ)-$kind-$$-$RANDOM"
  dir="$ART/$id"
  mkdir -p "$ART"
  mkdir "$dir" || die "no se pudo crear el run (ya existe): $dir"   # mkdir sin -p: nunca reutiliza
  mkdir "$dir/logs" "$dir/reports" "$dir/screenshots"
  : > "$dir/events.jsonl"
  sha="$(git -C "$ROOT" rev-parse HEAD 2>/dev/null || echo none)"
  dirty="$(git -C "$ROOT" status --porcelain 2>/dev/null | wc -l | tr -d ' ')"
  jq -n --arg run_id "$id" --arg kind "$kind" --arg created "$(utc_now)" \
        --arg sha "$sha" --argjson dirty "${dirty:-0}" \
        --arg host "$(hostname -s 2>/dev/null || echo unknown)" \
        --arg nproc "$(nproc 2>/dev/null || echo 0)" \
        --arg cmd "${DEV_RUN_CMD:-${0##*/} $kind}" \
        '{run_id:$run_id, kind:$kind, created_utc:$created, start_sha:$sha,
          start_dirty_entries:$dirty, host:$host, nproc:($nproc|tonumber), command:$cmd}' \
        > "$dir/start.json" || die "no se pudo escribir start.json"
  event_in "$dir" run.start ok "kind=$kind"
  printf '%s\n' "$dir"
}

event_in() {  # event_in <run_dir> <type> <outcome> [detalle]
  local dir="$1" type="$2" outcome="$3" detail="${4:-}"
  [ -d "$dir" ] || die "run inexistente: $dir"
  [ -e "$dir/manifest.json" ] && die "run ya cerrado, no se agregan eventos: $dir"
  need jq
  (
    flock -x 8
    local seq
    seq=$(( $(wc -l < "$dir/events.jsonl" 2>/dev/null || echo 0) + 1 ))
    jq -cn --arg run_id "$(basename "$dir")" --argjson seq "$seq" --arg ts "$(utc_now)" \
           --arg type "$type" --arg outcome "$outcome" --arg detail "$detail" \
           '{run_id:$run_id, seq:$seq, ts:$ts, type:$type, outcome:$outcome, detail:$detail}' >> "$dir/events.jsonl"
  ) 8>> "$dir/.events.lock"
}

finalize_run() {  # finalize_run <run_dir> <exit_code>
  local dir="$1" code="$2" tmp
  [ -d "$dir" ] || die "run inexistente: $dir"
  [ -e "$dir/manifest.json" ] && die "run ya cerrado: $dir"
  need jq; need sha256sum
  [[ "$code" =~ ^[0-9]{1,3}$ ]] || die "exit_code invalido: '$code'"
  event_in "$dir" run.end "$([ "$code" = 0 ] && echo ok || echo fail)" "exit=$code"
  local nev; nev=$(wc -l < "$dir/events.jsonl")
  jq -n --slurpfile start "$dir/start.json" --arg finished "$(utc_now)" \
        --argjson exit "$code" --argjson events "$nev" \
        '$start[0] + {finished_utc:$finished, exit_code:$exit, events:$events,
                      verdict:(if $exit == 0 then "PASS_EXIT" else "FAIL_EXIT" end)}' > "$dir/.manifest.tmp" \
    || die "manifest invalido"
  mv -n "$dir/.manifest.tmp" "$dir/manifest.json" || die "manifest no escrito"
  # sha256sums de todo el run excepto el propio fichero de hashes y el lock
  ( cd "$dir" && find . -type f ! -name 'sha256sums.txt*' ! -name .events.lock -print0 \
      | sort -z | xargs -0 sha256sum > sha256sums.txt.tmp ) || die "hashes no generados"
  mv -n "$dir/sha256sums.txt.tmp" "$dir/sha256sums.txt" || die "sha256sums no escrito"
  chmod -R a-w "$dir" 2>/dev/null || true
  echo "run cerrado: $dir exit=$code"
  return 0
}

verify_run() {  # verify_run <run_dir>: hashes y manifest coherentes
  local dir="$1"
  [ -d "$dir" ] || die "run inexistente: $dir"
  need sha256sum; need jq
  [ -f "$dir/manifest.json" ] || { echo "verify: sin manifest.json (run abierto o incompleto)"; return 1; }
  ( cd "$dir" && sha256sum --quiet -c sha256sums.txt ) || { echo "verify: hashes NO coinciden"; return 1; }
  local code; code=$(jq -r '.exit_code' "$dir/manifest.json")
  echo "verify: OK hashes=$(wc -l < "$dir/sha256sums.txt") manifest_exit=$code"
  return 0
}

smoke() {
  local dir rc=0 url code name
  need curl
  DEV_RUN_CMD="run.sh smoke"
  dir="$(new_run smoke)" || exit 2
  DEV_RUN_CMD="run.sh smoke"
  local urls="${SMOKE_URLS:-http://127.0.0.1:${DEMO_APP_PORT:-8080}/api/demo/v1/health}"
  for url in $urls; do
    name="$(echo "$url" | tr -c 'a-zA-Z0-9' '_')"
    code=$(curl -sS --max-time 5 -o "$dir/logs/$name.body" -w '%{http_code}' "$url" 2>"$dir/logs/$name.err") || code=000
    if [ "$code" = 200 ]; then
      event_in "$dir" smoke.health ok "$url http=$code"
    else
      event_in "$dir" smoke.health fail "$url http=$code"; rc=1
    fi
  done
  finalize_run "$dir" "$rc" >/dev/null
  echo "$dir"
  return "$rc"
}

collect() {
  local src="$1" dir rc=0
  verify_run "$src" >/dev/null || { echo "collect: el run origen no verifica"; return 1; }
  dir="$(new_run collect)" || exit 2
  mkdir -p "$dir/logs/source"
  cp "$src/manifest.json" "$src/sha256sums.txt" "$src/events.jsonl" "$dir/logs/source/" || rc=1
  event_in "$dir" collect.archive "$([ "$rc" = 0 ] && echo ok || echo fail)" "source=$(basename "$src")"
  finalize_run "$dir" "$rc" >/dev/null
  echo "$dir"
  return "$rc"
}

reproduce() {  # solo verifica y muestra; no ejecuta comandos registrados (sin shell arbitrario)
  local src="$1"
  verify_run "$src" || return 1
  jq -r '"run_id=\(.run_id)\nstart_sha=\(.start_sha) start_dirty=\(.start_dirty_entries)\ncommand=\(.command)\nexit_code=\(.exit_code)"' "$src/manifest.json"
  echo "reproduce: para repetir, hacer checkout de start_sha en un worktree limpio y ejecutar command a mano"
}

case "${1:-}" in
  new)       shift; new_run "${1:-}" ;;
  event)     shift; event_in "$@" ;;
  finalize)  shift; finalize_run "$@" ;;
  verify)    shift; verify_run "${1:-}" ;;
  smoke)     smoke ;;
  collect)   shift; collect "${1:?uso: collect <run_dir>}" ;;
  reproduce) shift; reproduce "${1:?uso: reproduce <run_dir>}" ;;
  ""|-h|--help) sed -n '2,20p' "${BASH_SOURCE[0]}" ;;
  *) die "subcomando desconocido: $1" ;;
esac
