#!/usr/bin/env bash
# Entrada unica de desarrollo/tests. Un solo repo, un solo stack, un lock para tareas pesadas,
# guarda de disco y rotacion de logs (evita el "disk leak" de corridas repetidas).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
ART="$ROOT/.artifacts"; mkdir -p "$ART"
MIN_GB="${MIN_GB:-12}"          # espacio libre minimo en / y en el volumen del repo
KEEP_LOGS="${KEEP_LOGS:-3}"     # logs de test conservados por tipo
export JAVA_HOME="${JAVA25_HOME:-$HOME/.sdkman/candidates/java/25.0.5.1+2-tem}"  # ignora JAVA_HOME ambiente (puede ser 21)

free_gb() { df -Pk "$1" | awk 'NR==2{printf "%d", $4/1024/1024}'; }

clean_light() {  # solo cosas regenerables y propias del proyecto
  for t in backend frontend toba; do ls -1t "$ART"/"$t"-*.log 2>/dev/null | tail -n +$((KEEP_LOGS+1)) | xargs -r rm -f || true; done
  rm -rf "$ROOT/frontend/dist" "$ROOT"/e2e/test-results "$ART"/screens/tmp 2>/dev/null || true
  docker image prune -f >/dev/null 2>&1 || true                       # solo imagenes colgantes
  docker builder prune -f --filter until=24h >/dev/null 2>&1 || true  # cache de build vieja
  # NUNCA: docker volume/container prune, ni nada fuera de este repo
}

guard() {
  for p in / "$ROOT"; do
    if [ "$(free_gb "$p")" -lt "$MIN_GB" ]; then
      echo "[guard] poco espacio en $p ($(free_gb "$p")G < ${MIN_GB}G): limpieza liviana" >&2
      clean_light
      [ "$(free_gb "$p")" -ge "$MIN_GB" ] || { echo "[guard] ABORTO: libera espacio en $p (no borro datos ajenos)" >&2; exit 75; }
    fi
  done
}

heavy() {  # serializa tareas pesadas entre agentes/sesiones
  guard
  exec 9>"$ART/heavy.lock"; flock 9
  "$@"
}

summarize() {  # imprime solo el resumen; el log completo queda rotado en .artifacts
  local log="$1" rc="$2"
  rg -N 'Tests run:.*Fail|BUILD|ERROR\] +[A-Za-z.]+(Test|IT)|passed|failed' "$log" | tail -15 || true
  echo "log: $log (exit=$rc)"
}

run_logged() {  # run_logged <tipo> <cmd...>
  local kind="$1"; shift; local log="$ART/$kind-$(date +%m%d-%H%M%S).log" rc=0
  "$@" >"$log" 2>&1 || rc=$?
  clean_light; summarize "$log" "$rc"; return "$rc"
}

cmd_demo_up() { docker compose up -d --build --wait; }

case "${1:-help}" in
  status)  df -h / "$ROOT" | awk 'NR==1||NR>1'; docker ps --filter name=siu- --format '{{.Names}} {{.Status}}';;
  clean)   clean_light; echo "ok";;
  guard)   guard; echo "disco ok";;
  backend) shift; heavy run_logged backend bash -c "cd backend && ./mvnw -B -ntp ${T:+-Dtest=$T -Dsurefire.failIfNoSpecifiedTests=false} verify";;
  frontend) heavy run_logged frontend bash -c "cd frontend && npm ci --no-audit --no-fund && npx tsc -b && npx vite build && npx vitest run";;
  e2e)     heavy run_logged frontend bash -c "$(declare -f cmd_demo_up); cmd_demo_up && cd e2e && NODE_PATH=../frontend/node_modules E2E_BASE_URL=http://localhost:8088 npx playwright test";;
  toba)    TOBA="${TOBA:-$ROOT/../siu-toba-modern}"; heavy run_logged toba bash -c "cd '$TOBA' && modern/scripts/baseline.sh ${V:-3.5.2}";;
  all)     "$0" backend && "$0" frontend && "$0" e2e;;
  *) cat <<H
uso: scripts/dev.sh <status|clean|guard|backend|frontend|e2e|toba|all>
  backend  mvnw verify (T=Clase para un solo test)   frontend  tsc+vite+vitest
  e2e      demo up + Playwright                      toba      baseline Toba (V=3.5.2|3.4.3)
  Todo lo pesado: flock unico + guarda de disco (MIN_GB=$MIN_GB) + logs rotados (KEEP_LOGS=$KEEP_LOGS).
H
;;
esac
