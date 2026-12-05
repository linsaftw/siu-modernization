#!/usr/bin/env bash
# Genera desde docs/inventory/specs/guarani_v{1,2}.json (con jq, sin python):
#   - backend/.../adaptadores/RutasGuarani.java  (tabla de rutas que el adaptador conoce)
#   - docs/compatibility/guarani-rest-paths.md   (matriz por path: IMPLEMENTADO | GAP)
# Uso: scripts/compat/generar-rutas-guarani.sh          (regenera)
#      scripts/compat/generar-rutas-guarani.sh --check  (falla si lo generado no coincide con el repo)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SPECS="$ROOT/docs/inventory/specs"
JAVA_OUT="$ROOT/backend/src/main/java/ar/linsaftw/demo/adaptadores/RutasGuarani.java"
MD_OUT="$ROOT/docs/compatibility/guarani-rest-paths.md"
MODO="${1:-generar}"


# Filas "version<TAB>metodo<TAB>ruta_completa<TAB>plantilla" para ambos specs, ordenadas.
filas() {
  local v spec base
  for v in v1 v2; do
    spec="$SPECS/guarani_${v}.json"
    base=$(jq -r '.basePath' "$spec")
    jq -r --arg v "$v" --arg base "$base" '
      .paths | to_entries[] as $p | $p.value | keys[] as $m
      | select($m != "parameters")
      | [$v, ($m | ascii_upcase), ($base + $p.key), $p.key] | @tsv' "$spec"
  done | LC_ALL=C sort -t$'\t' -k1,1 -k4,4 -k2,2
}

# Estado real leido del codigo (no de specs ni de una lista manual):
#   v1: GAP si la ruta figura en RUTAS_GAP_501 (rutas.ts); si no, IMPLEMENTADO.
#   v2: 'real' -> IMPLEMENTADO; 'parcial' o helper sintetico/reusado -> PARCIAL; sin definicion -> GAP.
#       Nombres de Definicion declarados aparte (status, info...) se resuelven en su declaracion.
RUTAS_TS="$ROOT/backend-node/src/modules/compat/rutas.ts"
OPS_V2_TS="$ROOT/backend-node/src/modules/compat/handlers/v2/operaciones-reales.ts"
GAP_501=$(sed -n '/RUTAS_GAP_501: readonly/,/;$/p' "$RUTAS_TS" | grep -o "'[^']*'" | tr -d "'" || true)

estado_de() {  # <version> <metodo> <ruta_completa> -> IMPLEMENTADO | PARCIAL | GAP
  local linea valor
  if [ "$1" = v1 ]; then
    if grep -qxF "$3" <<<"$GAP_501"; then echo GAP; else echo IMPLEMENTADO; fi
    return
  fi
  linea=$(grep -F "  '$2 $3': " "$OPS_V2_TS" | head -1 || true)
  if [ -z "$linea" ]; then echo GAP; return; fi
  if grep -q "estado: 'real'" <<<"$linea"; then echo IMPLEMENTADO; return; fi
  valor=$(sed -n -E "s/^  '[^']*': ([A-Za-z_][A-Za-z0-9_]*),.*/\1/p" <<<"$linea")
  if [ -n "$valor" ] && awk -v n="$valor" 'index($0, "const " n ": Definicion") == 1 { f = 1 } f && /estado:/ { print; exit }' "$OPS_V2_TS" | grep -q "estado: 'real'"; then
    echo IMPLEMENTADO
  else
    echo PARCIAL
  fi
}

generar_java() {
  {
    echo "// GENERADO por scripts/compat/generar-rutas-guarani.sh desde docs/inventory/specs. No editar a mano."
    echo "package ar.linsaftw.demo.adaptadores;"
    echo
    echo "import java.util.List;"
    echo
    echo "/** Operaciones del spec Guarani (v1 y v2). Estado real en docs/compatibility/guarani-rest-paths.md. */"
    echo "final class RutasGuarani {"
    echo
    echo "    record Ruta(String version, String metodo, String ruta, String plantilla) {"
    echo "    }"
    echo
    echo "    static final List<Ruta> TODAS = List.of("
    filas | awk -F'\t' '{printf "            new Ruta(\"%s\", \"%s\", \"%s\", \"%s\"),\n", $1, $2, $3, $4}' | sed '$ s/,$//'
    echo "    );"
    echo
    echo "    private RutasGuarani() {"
    echo "    }"
    echo "}"
  } > "$JAVA_OUT"
}

generar_md() {
  {
    echo "# Matriz de paths Guarani REST (generada, no editar a mano)"
    echo
    echo "Generada por \`scripts/compat/generar-rutas-guarani.sh\` desde \`docs/inventory/specs/guarani_v1.json\` y \`guarani_v2.json\`."
    echo "Estados segun el codigo de \`backend-node/src/modules/compat\` (v1: \`RUTAS_GAP_501\`; v2: \`estado\` en \`handlers/v2/operaciones-reales.ts\`):"
    echo "- IMPLEMENTADO: respuesta real (v2 \`real\`; v1 sin 501)."
    echo "- PARCIAL: responde con datos sinteticos o persistencia compat (v2 \`parcial\`); no cuenta como compatibilidad total."
    echo "- GAP: responde 501 \`COMPAT_NO_IMPLEMENTADO\`; no cuenta como compatibilidad."
    echo "Paridad con el oraculo Java por operacion: ver \`scripts/diff\` (diferencial v2)."
    echo "Auth de la instalacion Guarani, formato de error y paginacion: GAP (ver docs/COMPATIBILITY.md sec. 2)."
    echo
    echo "| Version | Metodo | Ruta | Estado |"
    echo "|---|---|---|---|"
    filas | while IFS=$'\t' read -r v m ruta plant; do
      echo "| $v | $m | \`$ruta\` | $(estado_de "$v" "$m" "$ruta") |"
    done
    echo
    estados=$(filas | while IFS=$'\t' read -r v m ruta plant; do estado_de "$v" "$m" "$ruta"; done)
    total=$(filas | wc -l | tr -d ' ')
    impl=$(grep -c '^IMPLEMENTADO$' <<<"$estados" || true)
    parc=$(grep -c '^PARCIAL$' <<<"$estados" || true)
    gap=$(grep -c '^GAP$' <<<"$estados" || true)
    echo "Total: $total operaciones; IMPLEMENTADO: $impl; PARCIAL: $parc; GAP: $gap."
  } > "$MD_OUT"
}

# Specs declaradas como fuente de verdad en docs/CONTRACTS.md (seccion "Specs fuente de verdad"):
# deben existir, y deben incluir demo-v1.yaml y las dos specs Guarani.
verificar_specs() {
  local doc="${SIU_CONTRATOS_DOC:-$ROOT/docs/CONTRACTS.md}" declaradas rutas faltan=0 requeridas
  declaradas=$(awk '/^## Specs fuente de verdad/{s=1; next} /^## /{s=0} s' "$doc" \
    | grep -oE '`(contracts|docs/inventory/specs)/[^`]+\.(yaml|json)`' | tr -d '`' | sort -u)
  if [ -z "$declaradas" ]; then echo "CONTRACTS.md: no declara specs fuente de verdad" >&2; return 1; fi
  for requeridas in contracts/demo-v1.yaml docs/inventory/specs/guarani_v1.json docs/inventory/specs/guarani_v2.json; do
    grep -qxF "$requeridas" <<<"$declaradas" || { echo "spec no declarada en CONTRACTS.md: $requeridas" >&2; faltan=1; }
  done
  while IFS= read -r rutas; do
    [ -f "$ROOT/$rutas" ] || { echo "spec declarada no existe: $rutas" >&2; faltan=1; }
  done <<<"$declaradas"
  return "$faltan"
}

verificar_specs || exit 1

if [ "$MODO" = --check ]; then
  tmp=$(mktemp -d)
  JAVA_OUT="$tmp/RutasGuarani.java"; MD_OUT="$tmp/guarani-rest-paths.md"
  generar_java; generar_md
  diff -q "$tmp/RutasGuarani.java" "$ROOT/backend/src/main/java/ar/linsaftw/demo/adaptadores/RutasGuarani.java" >/dev/null \
    || { echo "RutasGuarani.java desactualizado: correr scripts/compat/generar-rutas-guarani.sh" >&2; exit 1; }
  diff -q "$tmp/guarani-rest-paths.md" "$ROOT/docs/compatibility/guarani-rest-paths.md" >/dev/null \
    || { echo "guarani-rest-paths.md desactualizado" >&2; exit 1; }
  echo "rutas guarani al dia"
else
  mkdir -p "$(dirname "$JAVA_OUT")" "$(dirname "$MD_OUT")"
  generar_java; generar_md
  echo "generado: $JAVA_OUT"; echo "generado: $MD_OUT"
fi
