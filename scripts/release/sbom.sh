#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
mkdir -p docs/release
scripts/security/sbom-node.sh backend-node docs/release/sbom-backend-node.json siu-backend-node
scripts/security/sbom-node.sh frontend docs/release/sbom-frontend.json siu-frontend

{
  echo "# Inventario de licencias"
  echo
  echo "Generado desde los SBOM CycloneDX en \`docs/release/\`; incluye dependencias declaradas en los lockfiles, incluidas las de desarrollo. No constituye dictamen legal."
  echo
  echo "| Proyecto | Licencia | Componentes | Clasificacion |"
  echo "|---|---|---:|---|"
  for archivo in docs/release/sbom-backend-node.json docs/release/sbom-frontend.json; do
    jq -r --arg proyecto "$(basename "$archivo" .json | sed 's/^sbom-//')" '
      [.components[] | (.licenses[0].expression // "DESCONOCIDA")] | group_by(.) |
      .[] | [input_filename, .[0], (length|tostring)] | @tsv
    ' "$archivo" | while IFS=$'\t' read -r ruta licencia cantidad; do
      proyecto="${ruta##*/}"
      proyecto="${proyecto#sbom-}"
      case "$licencia" in
        *GPL*|*AGPL*|*LGPL*|*MPL*|*EPL*|*CDDL*) clase="copyleft; revisar condiciones" ;;
        DESCONOCIDA) clase="desconocida; revisar antes de distribuir" ;;
        *) clase="declarada; validar obligaciones" ;;
      esac
      printf '| %s | %s | %s | %s |\n' "${proyecto%.json}" "$licencia" "$cantidad" "$clase"
    done
  done
} > docs/release/LICENCIAS.md

for archivo in docs/release/sbom-backend-node.json docs/release/sbom-frontend.json; do
  jq -e '.bomFormat == "CycloneDX" and (.components | type == "array")' "$archivo" >/dev/null
  printf '%s componentes: %s\n' "$archivo" "$(jq '.components | length' "$archivo")"
done
printf 'Inventario de licencias: %s filas\n' "$(($(wc -l < docs/release/LICENCIAS.md) - 6))"
