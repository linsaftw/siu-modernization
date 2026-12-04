#!/usr/bin/env bash
# Wrapper del diferencial Java-oraculo vs Node. No compila ni instala nada.
# Uso: SIU_QA_ORACLE=URL SIU_QA_NODE=URL SIU_QA_CREDENCIALES=ruta.json scripts/diff/diff-routes.sh [RUN_ID]
# Evidencia: .artifacts/<run-id>/diff/ (no se sobrescribe un run previo).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUN_ID="${1:-$(date -u +%Y%m%dT%H%M%SZ)-$$}"
SALIDA="$ROOT/.artifacts/$RUN_ID/diff"

for v in SIU_QA_ORACLE SIU_QA_NODE SIU_QA_CREDENCIALES; do
  if [[ -z "${!v:-}" ]]; then
    echo "falta $v; no hay base sintetica configurada" >&2
    exit 2
  fi
done
if [[ -e "$SALIDA" ]]; then
  echo "el run $RUN_ID ya existe; evidencia inmutable" >&2
  exit 2
fi

mkdir -p "$SALIDA"
set +e
node "$ROOT/scripts/diff/diff-routes.ts" --salida "$SALIDA" 2>&1 | tee "$SALIDA/stdout.log"
rc=${PIPESTATUS[0]}
set -e
(cd "$SALIDA" && sha256sum report.json stdout.log > sha256sums.txt)
echo "exit=$rc salida=$SALIDA"
exit "$rc"
