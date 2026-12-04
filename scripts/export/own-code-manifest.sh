#!/usr/bin/env bash
# Lista el paquete publicable de codigo propio: solo archivos rastreados por git,
# excluyendo specs de origen externo, upstream/, .vendor, .env*, node_modules,
# target, logs y artefactos. Reglas en docs/legal/EXPORT-RULES.md.
#
# Uso: scripts/export/own-code-manifest.sh [--count | --check]
#   (sin opciones) imprime una ruta por linea, orden estable.
#   --count  imprime solo el total.
#   --check  sale con 1 si alguna ruta excluida quedo en la lista.
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
cd "$root"

# Rutas excluidas (ERE, una por elemento).
excludes=(
  '^docs/inventory/specs/'
  '^upstream/'
  '^\.vendor/'
  '^\.artifacts/'
  '^\.claude/worktrees/'
  '^\.claude/settings\.local\.json$'
  '^\.claude/[^/]*\.local\.[^/]+$'
  '(^|/)node_modules/'
  '(^|/)target/'
  '(^|/)dist/'
  '(^|/)logs?/'
  '(^|/)\.env$'
  '(^|/)\.env\.[^/]+$'
  '^docs/sbom/gitleaks-[^/]+\.json$'
  '\.log$'
)
exclude_re="$(IFS='|'; printf '%s' "${excludes[*]}")"

# Lista base: tracked por git, sin excluidos. .env.example se re-agrega
# explicitamente porque es la unica plantilla de entorno publicable.
list() {
  git ls-files --cached \
    | grep -Ev "$exclude_re" || true
  git ls-files --cached | grep -x '\.env\.example' || true
}

mode="${1:-}"
case "$mode" in
  --count) list | LC_ALL=C sort -u | wc -l | tr -d ' ' ;;
  --check)
    bad="$(list | grep -vx '\.env\.example' | grep -E "$exclude_re" || true)"
    if [ -n "$bad" ]; then
      echo "FALLO: rutas excluidas dentro del paquete:" >&2
      echo "$bad" >&2
      exit 1
    fi
    echo "manifest ok: $(list | LC_ALL=C sort -u | wc -l | tr -d ' ') archivos, 0 excluidos"
    ;;
  "") list | LC_ALL=C sort -u ;;
  *) echo "uso: $0 [--count | --check]" >&2; exit 2 ;;
esac
