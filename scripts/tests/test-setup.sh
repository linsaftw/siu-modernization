#!/usr/bin/env bash
# B3-W05: tests focales del configurador y de la prueba de conexion (sin DB, sin .env real).
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$ROOT/scripts/setup.sh"

CLAVE='clave-sintetica-larga-2026'
fallos=0
tmp="$(mktemp -d /tmp/opencode/siu-setup-test.XXXXXX)" || { echo "no se pudo crear temporal"; exit 1; }
trap 'rm -rf "$tmp"' EXIT

chk() {
  local esperado="$1" nombre="$2" rc
  shift 2
  "$@" >/dev/null 2>&1
  rc=$?
  if [[ "$rc" -eq "$esperado" ]]; then
    echo "ok   $nombre (rc=$rc)"
  else
    echo "FAIL $nombre: rc=$rc, esperado=$esperado"
    fallos=$((fallos + 1))
  fi
}

caso() {
  local esperado="$1" nombre="$2" rc
  shift 2
  "$@" >/dev/null 2>&1
  rc=$?
  if [[ "$rc" -eq "$esperado" ]]; then
    echo "ok   $nombre (rc=$rc)"
  else
    echo "FAIL $nombre: rc=$rc, esperado=$esperado"
    fallos=$((fallos + 1))
  fi
}

echo '== validaciones campo a campo =='
chk 0 "host localhost" validar_host 127.0.0.1
chk 0 "host DNS" validar_host db.intranet.local
chk 2 "host con esquema" validar_host http://127.0.0.1
chk 2 "host con credenciales" validar_host 'usuario@127.0.0.1'
chk 0 "puerto valido" validar_puerto 55432
chk 2 "puerto fuera de rango" validar_puerto 70000
chk 2 "puerto no numerico" validar_puerto abc
chk 0 "identificador valido" validar_identificador campus_demo DEMO_DB_NAME
chk 2 "identificador invalido" validar_identificador 1dem_o DEMO_DB_USER
chk 0 "password sintetica larga" validar_password "$CLAVE"
chk 2 "password debil" validar_password admin
chk 2 "password del ejemplo" validar_password change-me-synthetic-demo-only
chk 2 "password con espacio" validar_password 'clave con espacio'
chk 0 "clave IA valida" validar_clave_ia clave-sintetica-larga
chk 2 "clave IA corta" validar_clave_ia abc
chk 0 "perfil valido" validar_profile demo
chk 2 "perfil invalido" validar_profile 'demo local'
chk 0 "TLS local desactivado" validar_sslmode disable 127.0.0.1
chk 2 "TLS externo desactivado" validar_sslmode disable db.ejemplo.invalid
chk 0 "TLS externo require" validar_sslmode require db.ejemplo.invalid
chk 2 "TLS modo desconocido" validar_sslmode foo 127.0.0.1
chk 0 "URL IA https" validar_url_https https://ai.arkflame.com
chk 2 "URL IA http" validar_url_https http://ai.arkflame.com
chk 0 "puertos distintos" validar_puertos 55432 8080 8088
chk 2 "puertos repetidos" validar_puertos 8080 8080 8088

echo '== archivo ignorado, modo 0600 y secretos =='
printf '.env\n.env.*\n!.env.example\n' >"$tmp/.gitignore"
git -C "$tmp" init -q
caso 0 "verificar_ignore acepta .env ignorado" verificar_ignore "$tmp/.env"

mkdir -p "$tmp/versionable"
git -C "$tmp/versionable" init -q
printf 'DEMO_DB_NAME=campus_demo\n' >"$tmp/versionable/config.env"
caso 4 "verificar_ignore rechaza archivo versionable" verificar_ignore "$tmp/versionable/config.env"

export SIU_SETUP_ENV="$tmp/.env"
printf '%s\n' '' '55432' '' '' "$CLAVE" "$CLAVE" '' '8080' '8088' '' 'n' \
  | timeout 10 bash "$ROOT/scripts/setup.sh" >"$tmp/salida.txt" 2>&1
rc=$?
caso 0 "flujo interactivo completo" test "$rc" -eq 0
if [[ "$rc" -ne 0 ]]; then
  echo "--- salida del configurador ---"
  cat "$tmp/salida.txt"
fi
if [[ -f "$tmp/.env" ]]; then
  modo="$(stat -c %a "$tmp/.env")"
  caso 0 "modo 0600" test "$modo" = 600
  caso 0 "password escrita en .env" grep -Fq "DEMO_DB_PASSWORD=$CLAVE" "$tmp/.env"
  caso 0 "host local por defecto" grep -Fq 'DEMO_DB_HOST=127.0.0.1' "$tmp/.env"
  if grep -Fq 'change-me-synthetic-demo-only' "$tmp/.env"; then
    echo "FAIL: quedo la password sintetica del ejemplo"
    fallos=$((fallos + 1))
  else
    echo "ok   sin valor sintetico del ejemplo"
  fi
else
  echo "FAIL: no se creo .env"
  fallos=$((fallos + 1))
fi
if grep -Fq "$CLAVE" "$tmp/salida.txt"; then
  echo "FAIL: la password aparecio en la salida"
  fallos=$((fallos + 1))
else
  echo "ok   password no aparece en la salida"
fi

antes="$(sha256sum "$tmp/.env" | cut -d' ' -f1)"
printf 'n\n' | timeout 10 bash "$ROOT/scripts/setup.sh" >"$tmp/salida2.txt" 2>&1
rc=$?
caso 0 "existente: conservar sin reprompt" test "$rc" -eq 0
despues="$(sha256sum "$tmp/.env" | cut -d' ' -f1)"
caso 0 "existente: .env inalterado" test "$antes" = "$despues"

echo '== prueba de conexion con stub =='
if node --test "$ROOT/scripts/tests/test-probar-conexion.mjs" >"$tmp/node-test.txt" 2>&1; then
  echo 'ok   node tests probar-conexion'
  tail -n 4 "$tmp/node-test.txt"
else
  echo 'FAIL node tests probar-conexion'
  cat "$tmp/node-test.txt"
  fallos=$((fallos + 1))
fi

unset SIU_SETUP_ENV
if [[ "$fallos" -eq 0 ]]; then
  echo 'VEREDICTO=PASS'
  exit 0
fi
echo "VEREDICTO=FAIL ($fallos)"
exit 1
