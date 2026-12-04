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

# Rutas implementadas (sinteticas, 83 de 83 entre v1 y v2): responden 200 o 400/404 segun parametros. Sin GAP 501.
# Debe coincidir con GuaraniContratoCompatIntegracionTest (IMPLEMENTADAS_AMBAS + IMPLEMENTADAS_V2).
IMPLEMENTADAS=$'GET /status
GET /info
GET /personas
GET /personas/{persona}/agenda
GET /personas/{persona}/datosanalitico
GET /personas/{persona}/datospersonales
GET /docentes
GET /docentes/{id_docente}
GET /docentes/{id_docente}/comisiones
GET /docentes/{id_docente}/mesas
GET /alumnos
GET /cursos
POST /cursos
GET /cursos/{id_curso}
PUT /cursos/{id_curso}
DELETE /cursos/{id_curso}
GET /cursos/{id_curso}/alumnos
PUT /cursos/{id_curso}/comisiones/{id_comision}
DELETE /cursos/{id_curso}/comisiones/{id_comision}
GET /comisiones
GET /comisiones/{id_comision}
GET /comisiones/{id_comision}/docentes
GET /oferta-cursos
GET /convocatorias
GET /inscripciones
GET /inscripciones-mesas
GET /preinscriptos
GET /propuestas-formativas
GET /propuestas-formativas/{id_propuesta}
GET /planes-versiones
GET /planes-versiones/{id_plan_version}/actividades
POST /notificaciones-pagos
POST /morosos
PUT /convocatorias/{id_convocatoria}
GET /convocatorias/{id_convocatoria}/aspirantes
GET /convocatorias/{id_convocatoria}/definicion
GET /inscripciones/{id_inscripcion}
GET /preinscriptos/{id_preinscripcion}/agenda
GET /alumnos/{alumno}/certificados/{certificado}
GET /licencias-estudiantiles
POST /reaperturas-convocatorias
GET /alumnos-cambios-calidades
GET /alumnos-no-regulares
GET /alumnos-pasivos'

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

estado_de() {  # <version> <metodo> <plantilla> -> IMPLEMENTADO | GAP
  if grep -qxF "$2 $3" <<<"$IMPLEMENTADAS"; then echo IMPLEMENTADO; else echo GAP; fi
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
    echo "Alcance real: solo \`GET /status\` y \`GET /info\` (v1 y v2) estan IMPLEMENTADOS. El resto responde 501 \`COMPAT_NO_IMPLEMENTADO\` y **no cuenta como compatibilidad**."
    echo "Auth de la instalacion Guarani, formato de error y paginacion: GAP (ver docs/COMPATIBILITY.md sec. 2)."
    echo
    echo "| Version | Metodo | Ruta | Estado |"
    echo "|---|---|---|---|"
    filas | while IFS=$'\t' read -r v m ruta plant; do
      echo "| $v | $m | \`$ruta\` | $(estado_de "$v" "$m" "$plant") |"
    done
    echo
    total=$(filas | wc -l | tr -d ' ')
    impl=$(filas | while IFS=$'\t' read -r v m ruta plant; do estado_de "$v" "$m" "$plant"; done | grep -c IMPLEMENTADO || true)
    echo "Total: $total operaciones; IMPLEMENTADO: $impl; GAP: $((total - impl))."
  } > "$MD_OUT"
}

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
