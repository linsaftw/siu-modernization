#!/usr/bin/env bash
# B3-W05: configurador interactivo de .env para el stack demo.
# Nunca imprime secretos, escribe .env con 0600 y exige que este git-ignorado.
# Codigos: 0 = configuracion lista, 2 = cancelado/dato invalido agotado, 4 = error de escritura.
# Uso: make setup  (o SIU_SETUP_ENV=<ruta> bash scripts/setup.sh solo en pruebas).
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${SIU_SETUP_ENV:-$ROOT/.env}"
SALIR_DATO=2
SALIR_IO=4

# ---------- validaciones campo a campo (exportadas para tests focales) ----------

es_host_local() {
  local h="${1:-}"
  h="${h,,}"
  [[ "$h" == "localhost" || "$h" == "127.0.0.1" || "$h" == "::1" ]]
}

validar_entero() {
  local valor="${1:-}" min="$2" max="$3" nombre="${4:-valor}" n
  if [[ ! "$valor" =~ ^[0-9]+$ || ${#valor} -gt 10 ]]; then
    echo "$nombre: use un entero decimal sin signo (recibido: '$valor')." >&2
    return "$SALIR_DATO"
  fi
  n=$((10#$valor))
  if (( n < min || n > max )); then
    echo "$nombre: use un valor entre $min y $max (recibido: $n)." >&2
    return "$SALIR_DATO"
  fi
  return 0
}

validar_puerto() { validar_entero "${1:-}" 1 65535 "puerto" || return "$SALIR_DATO"; }

validar_identificador() {
  local valor="${1:-}" nombre="${2:-identificador}"
  if [[ ! "$valor" =~ ^[A-Za-z_][A-Za-z0-9_]*$ || ${#valor} -gt 63 ]]; then
    echo "$nombre: use 1-63 caracteres; empiece con letra o _ y solo letras, numeros o _ (recibido: '$valor')." >&2
    return "$SALIR_DATO"
  fi
  return 0
}

validar_host() {
  local h="${1:-}"
  if [[ -z "$h" || ${#h} -gt 253 || "$h" == *"@"* || "$h" == *"/"* || "$h" == *"?"* || "$h" == *"#"* ]]; then
    echo "DEMO_DB_HOST: use un host o IP sin esquema, puerto, barra ni credenciales (ejemplo: 127.0.0.1)." >&2
    return "$SALIR_DATO"
  fi
  if [[ "$h" != "::1" && ! "$h" =~ ^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$ ]]; then
    echo "DEMO_DB_HOST: formato no admitido; use un nombre DNS o IPv4 (ejemplo: 127.0.0.1 o db.intranet.local)." >&2
    return "$SALIR_DATO"
  fi
  return 0
}

validar_password() {
  local p="${1:-}"
  if [[ ! "$p" =~ ^[A-Za-z0-9._@%+=:/-]{10,128}$ ]]; then
    echo "DEMO_DB_PASSWORD: use 10-128 caracteres visibles sin espacios, comillas, '#', '\\\$' ni ';' (compose lee el valor tal cual)." >&2
    return "$SALIR_DATO"
  fi
  case "$p" in
    1234567890|12345678|admin|admin123|changeme|change-me|change-me-synthetic-demo-only|demo|password|postgres|siu|siu2026)
      echo "DEMO_DB_PASSWORD: ese valor es conocido o sintetico; elija otro distinto (no se mostrara en pantalla)." >&2
      return "$SALIR_DATO"
      ;;
  esac
  return 0
}

validar_clave_ia() {
  local c="${1:-}"
  if [[ ! "$c" =~ ^[A-Za-z0-9._-]{8,256}$ ]]; then
    echo "ARK_AI_API_KEY: use 8-256 caracteres visibles sin espacios (letras, numeros, . _ -); nunca la pegue en logs." >&2
    return "$SALIR_DATO"
  fi
  case "$c" in
    change-me|changeme|synthetic-demo-key|demo-key-1234)
      echo "ARK_AI_API_KEY: ese valor es sintetico; elija otro distinto." >&2
      return "$SALIR_DATO"
      ;;
  esac
  return 0
}

validar_profile() {
  local p="${1:-}"
  if [[ ! "$p" =~ ^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$ ]]; then
    echo "DEMO_PROFILE: use 1-32 caracteres; empiece con letra o numero y solo letras, numeros, _ o - (ejemplo: demo)." >&2
    return "$SALIR_DATO"
  fi
  return 0
}

validar_sslmode() {
  local modo="${1:-}" host="${2:-}"
  case "$modo" in
    disable|require|verify-full) ;;
    *)
      echo "DEMO_DB_SSLMODE: use disable, require o verify-full (disable solo para localhost)." >&2
      return "$SALIR_DATO"
      ;;
  esac
  if [[ "$modo" == "disable" ]] && ! es_host_local "$host"; then
    echo "DEMO_DB_SSLMODE: el host '$host' no es localhost; TLS es obligatorio. Use require o verify-full." >&2
    return "$SALIR_DATO"
  fi
  return 0
}

validar_url_https() {
  local url="${1:-}"
  if [[ ! "$url" =~ ^https://[A-Za-z0-9._-]+(:[0-9]+)?(/[A-Za-z0-9._~:/?#@!\$&()*+,;=%-]*)?$ ]]; then
    echo "ARK_AI_BASE_URL: use una URL https:// sin credenciales en la autoridad (ejemplo: https://ai.arkflame.com)." >&2
    return "$SALIR_DATO"
  fi
  return 0
}

validar_puertos() {
  local db="${1:-}" app="${2:-}" web="${3:-}"
  if [[ "$db" == "$app" || "$db" == "$web" || "$app" == "$web" ]]; then
    echo "Puertos repetidos: DEMO_DB_PORT=$db DEMO_APP_PORT=$app DEMO_WEB_PORT=$web; use tres puertos distintos." >&2
    return "$SALIR_DATO"
  fi
  return 0
}

# ---------- apoyo ----------

valor_ejemplo() {
  local clave="$1" defecto="$2" valor=""
  if [[ -f "$ROOT/.env.example" ]]; then
    valor="$(grep -m1 -E "^${clave}=" "$ROOT/.env.example" 2>/dev/null | cut -d= -f2- | tr -d '\r')"
    valor="$(printf '%s' "$valor" | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")"
  fi
  printf '%s' "${valor:-$defecto}"
}

confirmar() {
  local respuesta=""
  printf '%s [s/N] ' "$1" >&2
  IFS= read -r respuesta || return "$SALIR_DATO"
  case "${respuesta,,}" in
    s|si|sí) return 0 ;;
    *) return 1 ;;
  esac
}

pedir() {
  local nombre="$1" texto="$2" defecto="$3" validador="$4" extra="${5:-}" valor=""
  while true; do
    printf '%s [%s]: ' "$texto" "$defecto" >&2
    IFS= read -r valor || return "$SALIR_DATO"
    [[ -z "$valor" ]] && valor="$defecto"
    if [[ -n "$extra" ]]; then
      "$validador" "$valor" "$extra" && break
    else
      "$validador" "$valor" && break
    fi
  done
  printf -v "$nombre" '%s' "$valor"
  return 0
}

pedir_oculto() {
  local nombre="$1" texto="$2" validador="$3" confirmar_valor="${4:-0}" valor="" repeticion=""
  while true; do
    printf '%s (oculto): ' "$texto" >&2
    IFS= read -rs valor || return "$SALIR_DATO"
    printf '\n' >&2
    "$validador" "$valor" && break
  done
  if [[ "$confirmar_valor" == "1" ]]; then
    while true; do
      printf 'Repita %s (oculto): ' "$texto" >&2
      IFS= read -rs repeticion || return "$SALIR_DATO"
      printf '\n' >&2
      if [[ "$repeticion" == "$valor" ]]; then break; fi
      echo "No coinciden; intente de nuevo (valores ocultos)." >&2
    done
  fi
  printf -v "$nombre" '%s' "$valor"
  return 0
}

verificar_ignore() {
  local destino="$1" dir base
  dir="$(cd "$(dirname "$destino")" 2>/dev/null && pwd)" || { echo "setup: directorio de destino no accesible." >&2; return "$SALIR_IO"; }
  base="$(basename "$destino")"
  if git -C "$dir" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    if git -C "$dir" ls-files --error-unmatch -- "$base" >/dev/null 2>&1; then
      echo "setup: '$base' ya esta versionado; no se escribira. Retirelo del indice antes de continuar." >&2
      return "$SALIR_IO"
    fi
    if ! git -C "$dir" check-ignore -q -- "$base"; then
      echo "setup: '$base' no esta git-ignorado; no se escribira para evitar subir secretos." >&2
      return "$SALIR_IO"
    fi
  fi
  return 0
}

escribir_env() {
  local destino="$1" dir temporal=""
  dir="$(dirname "$destino")"
  mkdir -p "$dir" || { echo "setup: no se pudo crear $dir." >&2; return "$SALIR_IO"; }
  verificar_ignore "$destino" || return "$SALIR_IO"
  temporal="$(mktemp "${destino}.tmp.XXXXXX")" || { echo "setup: no se pudo crear archivo temporal." >&2; return "$SALIR_IO"; }
  chmod 600 "$temporal" || { rm -f "$temporal"; echo "setup: no se pudo fijar permisos 0600." >&2; return "$SALIR_IO"; }
  cat >"$temporal" <<EOF
# Generado por make setup (B3-W05). No editar a mano; .env esta git-ignorado.
# Valores sinteticos de demo: nunca credenciales reales ni de produccion.
DEMO_DB_HOST=$DB_HOST
DEMO_DB_PORT=$DB_PORT
DEMO_DB_NAME=$DB_NAME
DEMO_DB_USER=$DB_USER
DEMO_DB_PASSWORD=$DB_PASSWORD
DEMO_PROFILE=$DB_PROFILE
DEMO_APP_PORT=$APP_PORT
DEMO_WEB_PORT=$WEB_PORT
DEMO_DB_SSLMODE=$DB_SSLMODE
ARK_AI_PROVIDER=$IA_PROVIDER
ARK_AI_BASE_URL=$IA_BASE_URL
ARK_AI_API_KEY=$IA_API_KEY
ARK_AI_MODEL=$IA_MODEL
ARK_AI_TIMEOUT_MS=$IA_TIMEOUT_MS
ARK_AI_MAX_CONCURRENCY=$IA_CONCURRENCY
ARK_AI_MAX_RETRIES=$IA_RETRIES
EOF
  mv -f "$temporal" "$destino" || { rm -f "$temporal"; echo "setup: no se pudo escribir $destino." >&2; return "$SALIR_IO"; }
  chmod 600 "$destino" || { echo "setup: no se pudo confirmar permisos 0600 en $destino." >&2; return "$SALIR_IO"; }
  return 0
}

# ---------- flujo interactivo ----------

main() {
  umask 077
  local rc=0
  echo "setup: configuracion demo (defaults locales, secretos ocultos; nada se muestra en pantalla)." >&2

  if [[ -e "$ENV_FILE" ]]; then
    confirmar "Ya existe .env; desea reemplazarlo (sin copia de seguridad para no duplicar secretos)?" || {
      rc=$?
      if [[ $rc -eq "$SALIR_DATO" ]]; then
        echo "setup: entrada cerrada; no se modifico la configuracion existente." >&2
        return "$SALIR_DATO"
      fi
      echo "setup: configuracion existente conservada; se ejecutara la prueba de conexion." >&2
      return 0
    }
  fi

  DB_HOST="$(valor_ejemplo DEMO_DB_HOST 127.0.0.1)"
  DB_PORT="$(valor_ejemplo DEMO_DB_PORT 55432)"
  DB_NAME="$(valor_ejemplo DEMO_DB_NAME campus_demo)"
  DB_USER="$(valor_ejemplo DEMO_DB_USER campus)"
  DB_PROFILE="$(valor_ejemplo DEMO_PROFILE demo)"
  APP_PORT="$(valor_ejemplo DEMO_APP_PORT 8080)"
  WEB_PORT="$(valor_ejemplo DEMO_WEB_PORT 8088)"
  IA_PROVIDER="$(valor_ejemplo ARK_AI_PROVIDER offline)"
  IA_BASE_URL="$(valor_ejemplo ARK_AI_BASE_URL https://ai.arkflame.com)"
  IA_MODEL="$(valor_ejemplo ARK_AI_MODEL flash)"
  IA_TIMEOUT_MS="$(valor_ejemplo ARK_AI_TIMEOUT_MS 60000)"
  IA_CONCURRENCY="$(valor_ejemplo ARK_AI_MAX_CONCURRENCY 4)"
  IA_RETRIES="$(valor_ejemplo ARK_AI_MAX_RETRIES 2)"
  IA_API_KEY=""
  DB_PASSWORD=""
  DB_SSLMODE=""

  pedir DB_HOST "Host de PostgreSQL (localhost por defecto)" "$DB_HOST" validar_host || return "$SALIR_DATO"
  pedir DB_PORT "Puerto de PostgreSQL" "$DB_PORT" validar_puerto || return "$SALIR_DATO"
  pedir DB_NAME "Nombre de la base" "$DB_NAME" validar_identificador "DEMO_DB_NAME" || return "$SALIR_DATO"
  pedir DB_USER "Usuario de la base" "$DB_USER" validar_identificador "DEMO_DB_USER" || return "$SALIR_DATO"
  pedir_oculto DB_PASSWORD "Password de la base" validar_password 1 || return "$SALIR_DATO"

  pedir DB_PROFILE "Perfil de ejecucion" "$DB_PROFILE" validar_profile || return "$SALIR_DATO"
  pedir APP_PORT "Puerto de la API" "$APP_PORT" validar_puerto || return "$SALIR_DATO"
  pedir WEB_PORT "Puerto del web" "$WEB_PORT" validar_puerto || return "$SALIR_DATO"
  while ! validar_puertos "$DB_PORT" "$APP_PORT" "$WEB_PORT"; do
    pedir APP_PORT "Puerto de la API (debe diferir de DB y web)" "$APP_PORT" validar_puerto || return "$SALIR_DATO"
    pedir WEB_PORT "Puerto del web (debe diferir de DB y API)" "$WEB_PORT" validar_puerto || return "$SALIR_DATO"
  done

  if es_host_local "$DB_HOST"; then
    DB_SSLMODE="$(valor_ejemplo DEMO_DB_SSLMODE disable)"
  else
    echo "setup: host externo '$DB_HOST'. Solo se permite un destino explicitamente elegido y TLS obligatorio." >&2
    confirmar "Confirma que '$DB_HOST' es un destino autorizado para esta instalacion?" || {
      rc=$?
      [[ $rc -eq "$SALIR_DATO" ]] && return "$SALIR_DATO"
      echo "setup: host externo no confirmado; no se escribio .env." >&2
      return "$SALIR_DATO"
    }
    DB_SSLMODE="require"
  fi
  pedir DB_SSLMODE "Modo TLS (disable/require/verify-full)" "$DB_SSLMODE" validar_sslmode "$DB_HOST" || return "$SALIR_DATO"

  if confirmar "Configurar proveedor IA opcional ahora?"; then
    pedir IA_PROVIDER "Proveedor IA (offline/ark)" "$IA_PROVIDER" validar_identificador "ARK_AI_PROVIDER" || return "$SALIR_DATO"
    if [[ "${IA_PROVIDER,,}" == "ark" ]]; then
      pedir_oculto IA_API_KEY "Clave del proveedor IA" validar_clave_ia 1 || return "$SALIR_DATO"
      pedir IA_BASE_URL "URL base del proveedor IA" "$IA_BASE_URL" validar_url_https || return "$SALIR_DATO"
    else
      IA_PROVIDER="offline"
      IA_API_KEY=""
    fi
  else
    rc=$?
    [[ $rc -eq "$SALIR_DATO" ]] && return "$SALIR_DATO"
    IA_PROVIDER="offline"
    IA_API_KEY=""
  fi

  validar_url_https "$IA_BASE_URL" || return "$SALIR_DATO"
  validar_entero "$IA_TIMEOUT_MS" 1 600000 "ARK_AI_TIMEOUT_MS" || return "$SALIR_DATO"
  validar_entero "$IA_CONCURRENCY" 1 64 "ARK_AI_MAX_CONCURRENCY" || return "$SALIR_DATO"
  validar_entero "$IA_RETRIES" 0 10 "ARK_AI_MAX_RETRIES" || return "$SALIR_DATO"

  escribir_env "$ENV_FILE" || return "$SALIR_IO"
  echo "setup: .env escrito en $ENV_FILE (0600, git-ignorado)." >&2
  echo "setup: host=$DB_HOST puerto=$DB_PORT base=$DB_NAME; secretos no mostrados." >&2
  echo "setup: a continuacion se prueba la conexion con timeout (sin leer datos)." >&2
  return 0
}

if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  main "$@"
  exit $?
fi
