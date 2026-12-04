#!/usr/bin/env bash
# SessionStart: inyecta al contexto el estado del repo (rama, SHA, dirty, gates por SHA).
# Solo lee: no corre tests ni builds. Si falta jq o dev.sh, informa y sigue (no bloquea).
set -uo pipefail
proj="${CLAUDE_PROJECT_DIR:-$(pwd)}"
cd "$proj" 2>/dev/null || exit 0

if ! command -v jq >/dev/null 2>&1; then
  echo "session-start: falta jq (instalar para ver el estado del repo)" >&2
  exit 0
fi

if [ -x scripts/dev.sh ]; then
  status=$(scripts/dev.sh status --json 2>/dev/null) || status=""
else
  status=""
fi

if [ -z "$status" ] || ! jq -e . >/dev/null 2>&1 <<<"$status"; then
  ctx="Estado del repo: no disponible (scripts/dev.sh status --json falló). Usa make doctor."
else
  ctx=$(jq -r '
    "Estado del repo (scripts/dev.sh status): rama \(.branch), SHA \(.sha[0:12]), archivos sin commitear \(.dirty), disco libre \(.disk_free_gb)G.\n" +
    ([.gates[] | "  gate \(.gate): \(.state)\(if .reason then " (" + .reason + ")" else "" end)"] | join("\n")) +
    "\nLos gates solo valen para su SHA; STALE/NONE = volver a correr el gate antes de afirmar que pasa."
  ' <<<"$status")
fi

jq -n --arg ctx "$ctx" '{hookSpecificOutput: {hookEventName: "SessionStart", additionalContext: $ctx}}'
exit 0
