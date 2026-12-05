#!/usr/bin/env bash
# Prueba sintetica de los codigos de respuesta de cobertura-rutas.sh (positivo y negativo).
# Uso: scripts/diff/cobertura-rutas.test.sh   (exit 0 = ambos casos se comportan como se espera)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT="$ROOT/scripts/diff/cobertura-rutas.sh"
TMP="$(mktemp -d "${TMPDIR:-$ROOT/.artifacts}/cobertura-test.XXXXXX" 2>/dev/null || mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/java"

cabecera=$'id\tverbo\truta\tcontrolador\tmetodo_java\tdto_entrada\tdto_salida\tauth\trol\terrores_conocidos\tidempotencia\tfuente'

yaml() {  # $1 = codigos declarados en responses
  cat > "$TMP/contrato.yaml" <<EOF
openapi: 3.0.3
paths:
  /x/{id}:
    get:
      summary: prueba
      responses:
$1
EOF
}

rutas() {  # $1 = errores_conocidos de la fila demo
  printf '%s\n' "$cabecera" \
    "1	GET	/api/demo/v1/x/{id}	X.java	leer	-	XDto	auth	-	$1	no declarada	synthetic" > "$TMP/routes.tsv"
}

correr() {  # imprime salida y exit del script con el inventario sintetico
  SIU_COBERTURA_INV="$TMP/routes.tsv" SIU_COBERTURA_JAVA="$TMP/java" SIU_COBERTURA_YAML="$TMP/contrato.yaml" \
    bash "$SCRIPT" 2>&1
}

fallos=0

# Positivo: el YAML declara 200, 400 y 404; la fila declara 400 y 404 -> exit 0.
yaml "$(printf "        '200':\n          description: ok\n        '400':\n          description: mal\n        '404':\n          description: nada\n")"
rutas "400, 404 COMPAT_RUTA_NO_EXISTE"
if salida="$(correr)"; then
  echo "PASS positivo: codigos declarados en el contrato -> exit 0"
else
  echo "FAIL positivo: se esperaba exit 0"; echo "$salida"; fallos=$((fallos + 1))
fi

# Negativo: la fila declara 409 y el YAML no lo declara -> exit 1 y el codigo aparece en la salida.
rutas "400, 409"
if salida="$(correr)"; then
  echo "FAIL negativo: se esperaba exit 1 con 409 sin contrato"; fallos=$((fallos + 1))
elif grep -qP 'codigo\tGET\t/x/\{id\}\t409$' <<<"$salida"; then
  echo "PASS negativo: 409 sin contrato -> exit 1 y listado"
else
  echo "FAIL negativo: exit 1 pero sin 409 en el listado"; echo "$salida"; fallos=$((fallos + 1))
fi

[[ "$fallos" -eq 0 ]]
