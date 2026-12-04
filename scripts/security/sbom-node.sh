#!/usr/bin/env bash
# SBOM CycloneDX 1.6 para un paquete npm, sin herramientas globales.
# Uso: sbom-node.sh <dir-con-package-lock.json> <salida.cdx.json> <nombre-raiz>
# Fuente: package-lock.json (version, dev/prod, licencia de respaldo) y
# node_modules/<ruta>/package.json (licencia preferida si esta instalado).
# Los binarios opcionales de otra plataforma no instalados quedan con la licencia del lock.
set -euo pipefail
DIR="$1"; SALIDA="$2"; RAIZ="$3"
LOCK="$DIR/package-lock.json"
[[ -f "$LOCK" ]] || { echo "falta $LOCK" >&2; exit 2; }
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
TSV="$TMP/comp.tsv"
jq -r '.packages | to_entries[] | select(.key != "") |
  [.key, (.key | split("node_modules/") | last), (.value.version // "0.0.0"),
   ((.value.dev // false)|tostring), (.value.license // "UNKNOWN" | tostring)] | @tsv' "$LOCK" |
while IFS=$'\t' read -r key name version dev lockLic; do
  lic="$lockLic"
  pj="$DIR/$key/package.json"
  if [[ -f "$pj" ]]; then
    lic="$(jq -r 'if (.license|type)=="string" then .license
      elif (.license|type)=="object" then (.license.type // "UNKNOWN")
      elif (.licenses|type)=="array" then ([.licenses[] | (.type // .)] | join(" OR "))
      else "UNKNOWN" end' "$pj" 2>/dev/null || echo UNKNOWN)"
  fi
  [[ -n "$lic" ]] || lic="UNKNOWN"
  printf '%s\t%s\t%s\t%s\t%s\n' "$key" "$name" "$version" "$dev" "$lic"
done > "$TSV"
jq -R -s --arg raiz "$RAIZ" --arg ts "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '
  split("\n") | map(select(length>0) | split("\t")) as $rows |
  {
    bomFormat: "CycloneDX", specVersion: "1.6",
    serialNumber: ("urn:uuid:" + ($raiz | @base64 | .[0:32])),
    version: 1,
    metadata: { timestamp: $ts, component: { type: "application", name: $raiz, "bom-ref": $raiz } },
    components: [ $rows[] |
      . as [$key,$name,$ver,$dev,$lic] |
      { type: "library", "bom-ref": ("npm:" + $key + "@" + $ver),
        name: $name, version: $ver,
        purl: ("pkg:npm/" + ($name | gsub("@";"%40")) + "@" + $ver),
        scope: (if $dev == "true" then "optional" else "required" end),
        licenses: (if $lic == "UNKNOWN" then [] else [ { expression: $lic } ] end),
        properties: [ { name: "siu:lock-path", value: $key } ] }
    ]
  }' "$TSV" > "$SALIDA"
echo "$(jq '.components|length' "$SALIDA") componentes -> $SALIDA"
