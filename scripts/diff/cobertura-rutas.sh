#!/usr/bin/env bash
# Cobertura del inventario de rutas: rutas declaradas en el oraculo Java
# (backend/src/main, anotaciones *Mapping) y en contracts/demo-v1.yaml contra docs/node/routes.tsv.
# No ejecuta servidores ni tests: solo lee archivos. Salida: TSV "fuente<TAB>verbo<TAB>ruta" de lo faltante.
# Uso: scripts/diff/cobertura-rutas.sh [SALIDA_TSV]   (exit 0 = cobertura 100%, 1 = faltan rutas)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SALIDA="${1:-}"
INV="${SIU_COBERTURA_INV:-$ROOT/docs/node/routes.tsv}"
JAVA="${SIU_COBERTURA_JAVA:-$ROOT/backend/src/main/java}"
YAML="${SIU_COBERTURA_YAML:-$ROOT/contracts/demo-v1.yaml}"

# Inventario normalizado: VERBO<TAB>ruta (sin la cabecera), solo verbos concretos.
inv="$(awk -F'\t' 'NR>1 && $2 ~ /^(GET|POST|PUT|PATCH|DELETE)$/ {print $2"\t"$3}' "$INV" | sort -u)"

# Java: anotacion de clase (prefijo) + anotaciones de metodo. Se aplana cada archivo a una linea
# por anotacion; el prefijo de clase es el @RequestMapping de nivel superior (primer match del archivo).
java_rutas="$(
  while IFS= read -r f; do
    prefijo="$(rg -o --no-filename '^@RequestMapping\((?:path\s*=\s*|value\s*=\s*)?"([^"]*)"' -r '$1' "$f" | head -1 || true)"
    rg -U -o --no-filename '@(Get|Post|Put|Patch|Delete)Mapping\((?:[^)]*?)?"([^"]*)"' -r '$1 $2' "$f" 2>/dev/null |
      while read -r verbo ruta; do
        printf '%s\t%s%s\n' "$(echo "$verbo" | tr a-z A-Z | sed 's/MAPPING$//')" "$prefijo" "$ruta"
      done
  done < <(rg -l '@(Get|Post|Put|Patch|Delete)Mapping' "$JAVA")
)"

# OpenAPI: pares metodo/ruta bajo "paths:" (formato YAML de contracts/demo-v1.yaml).
yaml_rutas="$(awk '
  /^  \/[^ ]*:/ { ruta=$1; sub(/:$/,"",ruta); next }
  /^    (get|post|put|patch|delete):/ { v=$1; sub(/:$/,"",v); printf "%s\t/api/demo/v1%s\n", toupper(v), ruta }
' "$YAML" 2>/dev/null || true)"

# Normaliza placeholders de Spring/OpenAPI ({x} ya es comun) y quita barra final.
normaliza() { sed -E 's#/+$##; s#^$##' | awk -F'\t' 'NF==2 && $2!="" {print $1"\t"$2}' | sort -u; }

fuentes="$(printf '%s\n' "$java_rutas" | normaliza | sed 's/^/java\t/')
$(printf '%s\n' "$yaml_rutas" | normaliza | sed 's/^/yaml\t/')"

fuentes_ok="$(printf '%s\n' "$fuentes" | awk -F'\t' 'NF==3' | sort -u)"
# Comparacion por "verbo<TAB>ruta" (2 columnas). faltan = fuentes cuyo par no esta en el inventario.
pares_fuente="$(printf '%s\n' "$fuentes_ok" | awk -F'\t' '{print $2"\t"$3}' | sort -u)"
pares_inv="$(printf '%s\n' "$inv" | sort -u)"
pares_faltan="$(comm -23 <(printf '%s\n' "$pares_fuente") <(printf '%s\n' "$pares_inv"))"
faltan="$(while IFS=$'\t' read -r verbo ruta; do
  [[ -z "$verbo" ]] && continue
  printf '%s\n' "$fuentes_ok" | awk -F'\t' -v v="$verbo" -v r="$ruta" '$2==v && $3==r {print $1"\t"$2"\t"$3; exit}'
done <<< "$pares_faltan")"

total="$(printf '%s\n' "$fuentes_ok" | awk 'NF' | wc -l)"
nfalt="$(printf '%s\n' "$faltan" | awk 'NF==3' | wc -l)"
echo "rutas_fuente=$total faltantes=$nfalt inventario=$(printf '%s\n' "$inv" | wc -l)"
if [[ -n "$SALIDA" ]]; then printf '%s\n' "$faltan" | awk 'NF==3' > "$SALIDA"; fi
printf '%s\n' "$faltan" | awk 'NF==3'

# Codigos de respuesta: cada codigo de errores_conocidos (routes.tsv, columna 10) de una ruta demo
# debe estar declarado en las responses de su operacion en el YAML. Rutas sin entrada en el YAML
# no tienen contrato y se cuentan aparte (sin_contrato), no fallan.
ERR_TSV="$(awk -F'\t' -v p='/api/demo/v1' 'NR>1 && $2 ~ /^(GET|POST|PUT|PATCH|DELETE)$/ && index($3, p"/")==1 {
  e=$10; gsub(/[,\/]/, " ", e); n=split(e, a, " ")
  for (i=1; i<=n; i++) if (a[i] ~ /^[1-5][0-9][0-9]$/) print $2"\t"substr($3, length(p)+1)"\t"a[i]
}' "$INV" | sort -u)"
YAML_RESP="$(awk '
  /^  \/[^ ]*:/ { ruta=$1; sub(/:$/,"",ruta); next }
  /^    (get|post|put|patch|delete):/ { v=$1; sub(/:$/,"",v); verbo=toupper(v); next }
  /^      responses:/ { enresp=1; next }
  /^      [a-zA-Z]/ { enresp=0 }
  enresp && /^        [\x27"]?[1-5][0-9][0-9][\x27"]?:/ { c=$1; gsub(/[\x27":]/,"",c); printf "%s\t%s\t%s\n", verbo, ruta, c }
' "$YAML" 2>/dev/null | sort -u || true)"
ncontratos="$(awk -F'\t' 'NR==FNR {op[$1"\t"$2]=1; next} (($1"\t"$2) in op) {print}' <(printf '%s\n' "$YAML_RESP") <(printf '%s\n' "$ERR_TSV") | cut -f1,2 | sort -u | wc -l)"
codigos_faltan="$(awk -F'\t' 'NR==FNR {ok[$1"\t"$2"\t"$3]=1; op[$1"\t"$2]=1; next}
  ($1"\t"$2) in op && !(($1"\t"$2"\t"$3) in ok) {print "codigo\t"$1"\t"$2"\t"$3}' \
  <(printf '%s\n' "$YAML_RESP") <(printf '%s\n' "$ERR_TSV"))"
ncod="$(printf '%s\n' "$codigos_faltan" | awk 'NF==4' | wc -l)"
echo "codigos_faltan=$ncod operaciones_con_contrato=$ncontratos"
printf '%s\n' "$codigos_faltan" | awk 'NF==4'
[[ "$nfalt" -eq 0 && "$ncod" -eq 0 ]]
