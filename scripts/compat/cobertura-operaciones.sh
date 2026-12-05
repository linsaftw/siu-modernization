#!/usr/bin/env bash
# Informe de cobertura por operacion Guarani (id de OPERACIONES_GUARANI en backend-node/src/modules/compat/operaciones.ts)
# frente a los tests de backend-node/tests/compat. Solo lectura, con sed/awk/rg (sin python).
# Heuristica: una operacion tiene test dedicado si, en un archivo de tests/compat que NO es enumerador
# generico, aparece su ruta (placeholders {x} como cualquier segmento; la URL debe cerrar en ' " ` ? o fin)
# y el metodo entre comillas. Los enumeradores genericos (tabla completa) no cuentan como caso.
# Uso: scripts/compat/cobertura-operaciones.sh [SALIDA_MD]   (default docs/compatibility/cobertura-operaciones.md)
# Exit 0 siempre que el informe se escriba; las faltantes quedan listadas en el informe.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OPS="$ROOT/backend-node/src/modules/compat/operaciones.ts"
TESTS="$ROOT/backend-node/tests/compat"
HANDLERS="$ROOT/backend-node/src/modules/compat/handlers"
SALIDA="${1:-$ROOT/docs/compatibility/cobertura-operaciones.md}"
GENERICOS='^(contrato-operaciones\.db|rutas|contrato-specs)\.test\.ts$'

ops="$(sed -nE 's/^\{ id: ([0-9]+), metodo: "([A-Z]+)", ruta: "([^"]+)", version: "(v[12])".*/\1\t\2\t\3\t\4/p' "$OPS")"

# Regex de la ruta: {x} -> segmento; escapa el resto.
regex_de() {
  awk '{
    s = $0; out = ""
    while (match(s, /\{[^}]+\}/)) {
      out = out gensub(/[][.^$*+?()|\\]/, "\\\\&", "g", substr(s, 1, RSTART-1)) "[^/\x27\"`?]+"
      s = substr(s, RSTART+RLENGTH)
    }
    out = out gensub(/[][.^$*+?()|\\]/, "\\\\&", "g", s)
    print out
  }' <<<"$1"
}

archivos_dedicados() {  # $1 metodo, $2 ruta -> archivos de test que la cubren
  local re f base
  re="$(regex_de "$2")"
  for f in "$TESTS"/*.ts; do
    base="$(basename "$f")"
    [[ "$base" =~ $GENERICOS ]] && continue
    rg -q -e "$re[\x27\"\`?]" -e "$re\$" "$f" 2>/dev/null || continue
    rg -q -F -e "'$1'" -e "\"$1\"" "$f" 2>/dev/null || continue
    echo "$base"
  done
}

handler_de() {  # $1 metodo, $2 ruta -> origen del handler v2 o "generico"
  if rg -q -F "'$1 $2'" "$HANDLERS" 2>/dev/null; then echo "operaciones-reales.ts"; else echo "-"; fi
}

{
  echo "# Cobertura de tests por operacion Guarani (generado)"
  echo
  echo "Generado por \`scripts/compat/cobertura-operaciones.sh\` desde \`backend-node/src/modules/compat/operaciones.ts\` y \`backend-node/tests/compat/\`."
  echo "Criterio: test dedicado = archivo de tests/compat que no es enumerador generico (\`contrato-operaciones.db\`, \`rutas\`, \`contrato-specs\`) y contiene la ruta y el metodo de la operacion. Heuristica textual: no prueba el assert, solo que hay un caso que la invoca."
  echo
  echo "| id | Metodo | Ruta | Version | Handler v2 (operaciones-reales.ts) | Tests dedicados |"
  echo "|---|---|---|---|---|---|"
  total=0; con=0; sin=0; listado_sin=""
  while IFS=$'\t' read -r id m ruta ver; do
    [[ -z "$id" ]] && continue
    total=$((total + 1))
    deds="$(archivos_dedicados "$m" "$ruta" | paste -sd ',' - | sed 's/,/, /g')"
    if [[ -n "$deds" ]]; then con=$((con + 1)); cel="$deds"; else sin=$((sin + 1)); cel="**SIN CASO**"; listado_sin+="$id $m $ruta"$'\n'; fi
    hand="-"; [[ "$ver" = v2 ]] && hand="$(handler_de "$m" "$ruta")"
    echo "| $id | $m | \`$ruta\` | $ver | $hand | $cel |"
  done <<<"$ops"
  echo
  echo "Total: $total operaciones; con test dedicado: $con; sin caso explicito: $sin."
  echo
  echo "## Sin caso explicito"
  echo
  if [[ -n "$listado_sin" ]]; then
    printf '%s' "$listado_sin" | awk 'NF' | sed 's/^/- /'
  else
    echo "Ninguna."
  fi
} > "$SALIDA"

echo "generado: $SALIDA"
