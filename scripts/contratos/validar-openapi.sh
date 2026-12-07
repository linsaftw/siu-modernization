#!/usr/bin/env bash
# Valida contracts/demo-v1.yaml con el linter OpenAPI 3.x (@redocly/cli) instalado FUERA del repo.
# No toca package.json ni lockfiles. Uso: scripts/contratos/validar-openapi.sh [CONTRATO]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
HERRAMIENTA="${SIU_OPENAPI_TOOLS:-/run/media/linsaftw/SDD/work/tools/openapi}"
REDOCLY="$HERRAMIENTA/node_modules/.bin/redocly"
CONTRATO="${1:-$ROOT/contracts/demo-v1.yaml}"

if [[ ! -x "$REDOCLY" ]]; then
  echo "ERROR: no encuentro redocly en $REDOCLY" >&2
  echo "Instalar: mkdir -p $HERRAMIENTA && cd $HERRAMIENTA && npm init -y && npm i @redocly/cli yaml" >&2
  echo "O apuntar otra ruta con SIU_OPENAPI_TOOLS=<dir>." >&2
  exit 2
fi
if [[ ! -f "$CONTRATO" ]]; then
  echo "ERROR: no existe el contrato $CONTRATO" >&2
  exit 2
fi

# --format=stylish da salida legible; el exit de redocly es 0 solo sin errores (los avisos no fallan).
exec "$REDOCLY" lint --format=stylish "$CONTRATO"
