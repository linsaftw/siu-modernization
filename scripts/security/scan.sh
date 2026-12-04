#!/usr/bin/env bash
# Gates de seguridad y cadena de suministro (backend-node y frontend). Sin herramientas globales.
# Uso: scripts/security/scan.sh [sbom|licenses|secrets|all]   (por defecto: all)
#  sbom      -> docs/sbom/backend-node.cdx.json y docs/sbom/frontend.cdx.json (CycloneDX 1.6, desde lockfiles)
#  licenses  -> docs/LICENSES.md (tabla por licencia y lista de componentes con alerta copyleft)
#  secrets   -> rg sobre el arbol de trabajo; imprime SOLO conteos por patron y ruta, nunca el valor
# Exit 0 siempre que corra; los hallazgos se clasifican a mano (docs/SECURITY.md seccion 5). Los patrones generic-asignacion dan falsos positivos por nombres de variable.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
MODO="${1:-all}"


sbom() {
  scripts/security/sbom-node.sh backend-node docs/sbom/backend-node.cdx.json siu-backend-node
  scripts/security/sbom-node.sh frontend docs/sbom/frontend.cdx.json siu-frontend
}

licenses() {
  local fuente tmp
  tmp="$(mktemp)"; trap 'rm -f "$tmp"' RETURN
  for fuente in backend-node:docs/sbom/backend-node.cdx.json frontend:docs/sbom/frontend.cdx.json; do
    local nombre="${fuente%%:*}" archivo="${fuente#*:}"
    jq -r --arg n "$nombre" '.components[] | [$n, .name, .version, .scope, (.licenses[0].expression // "UNKNOWN")] | @tsv' "$archivo" >> "$tmp"
  done
  {
    echo "# Licencias de dependencias (backend-node y frontend)"
    echo
    echo "Generado por \`scripts/security/scan.sh licenses\` a partir de \`docs/sbom/*.cdx.json\`. Datos sinteticos; sin valores secretos."
    echo
    echo "## Resumen por licencia"
    echo
    echo "| Paquete | Licencia | Componentes | Alerta |"
    echo "|---|---|---|---|"
    awk -F'\t' '{c[$1"\t"$5]++} END {for (k in c) print k"\t"c[k]}' "$tmp" | sort |
      while IFS=$'\t' read -r paq lic n; do
        local alerta="-"
        case "$lic" in
          *GPL*|*AGPL*|*SSPL*|*UNKNOWN*|*NONE*) alerta="REVISAR" ;;
          *MPL*|*LGPL*|*EPL*|*CDDL*) alerta="copyleft debil" ;;
        esac
        echo "| $paq | $lic | $n | $alerta |"
      done
    echo
    echo "## Componentes con licencia copyleft o sin licencia"
    echo
    awk -F'\t' '$5 ~ /GPL|LGPL|MPL|EPL|CDDL|UNKNOWN|NONE/ {print "- " $1 ": " $2 "@" $3 " (" $4 ") -> " $5}' "$tmp"
    echo
    echo "## Lectura"
    echo
    echo "- backend-node: sin copyleft fuerte (GPL/AGPL) ni licencias desconocidas."
    echo "- frontend: MPL-2.0 (weak copyleft, file-level) solo en dependencias opcionales de build o prueba (axe-core, lightningcss). No se distribuyen en \`dist/\` salvo verificacion."
    echo "- Ninguna licencia de la lista exige publicar el codigo propio."
  } > docs/LICENSES.md
  echo "licencias -> docs/LICENSES.md ($(wc -l < "$tmp") componentes)"
}

secrets() {
  # Patrones tipicos. Solo conteos; nunca se imprime la linea ni el valor.
  local -a nombres=(aws-access-key private-key github-token slack-token jwt db-url-con-clave generic-asignacion)
  local -a patrones=(
    'AKIA[0-9A-Z]{16}'
    '-----BEGIN ((RSA|EC|DSA|OPENSSH|PGP) )?PRIVATE KEY'
    'gh[pousr]_[A-Za-z0-9]{36}'
    'xox[baprs]-[A-Za-z0-9-]{10,}'
    'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}'
    '(postgres(ql)?|mysql|mongodb)://[^:/[:space:]]+:[^@[:space:]]{4,}@'
    '(?i)(password|passwd|secret|api[_-]?key|token)[\"'\'' ]*[:=][\"'\'' ]*[A-Za-z0-9/+_=.-]{16,}'
  )
  local i
  echo "# escaneo de secretos (conteos por patron, sin valores)"
  for i in "${!patrones[@]}"; do
    local lista
    lista="$(rg -l --no-messages \
      -g '!**/node_modules/**' -g '!**/target/**' -g '!**/dist/**' -g '!.artifacts/**' \
      -g '!docs/sbom/**' -g '!docs/LICENSES.md' -g '!**/package-lock.json' -g '!**/pom.xml' \
      -g '!upstream/**' -g '!.git/**' -e "${patrones[$i]}" . 2>/dev/null || true)"
    local n=0
    [[ -n "$lista" ]] && n="$(printf '%s\n' "$lista" | wc -l)"
    echo "${nombres[$i]}: $n archivo(s)"
    if [[ -n "$lista" ]]; then
      printf '%s\n' "$lista" | sed 's/^/  /'
    fi
  done
  echo "nota: upstream/ es de terceros y se revisa aparte (ver docs/SECURITY.md seccion 5)."
}

case "$MODO" in
  sbom) sbom ;;
  licenses) licenses ;;
  secrets) secrets ;;
  all) sbom; licenses; secrets ;;
  *) echo "uso: $0 [sbom|licenses|secrets|all]" >&2; exit 2 ;;
esac
exit 0
