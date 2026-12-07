#!/usr/bin/env bash
# B3-W06: perfil productivo controlado. Falla cerrado (exit 2) y nombra exactamente qué falta;
# nunca imprime un éxito falso. Solo arranca cuando el perfil está completo.
#
# Reutiliza lo ya integrado, sin reimplementarlo:
#   - validadores de `make setup` (scripts/setup.sh), cargados como biblioteca, sin prompts ni .env demo;
#   - `make -n setup` como comprobación de que la fase de configuración sigue disponible;
#   - compose (docker-compose.yml + docker-compose.node.yml), cuyo one-shot `migracion` ejecuta
#     scripts/db/migrar.mjs antes de que la app pueda dar /ready;
#   - el chequeo real de /api/demo/v1/health/ready dentro del contenedor app.
# Seguridad: sin seeds demo, secretos solo por entorno o SIU_PROD_ENV_FILE (0600, git-ignorado),
# TLS en el perímetro, stop sin `down -v` (los volúmenes nunca se borran).
set -uo pipefail

PROD_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SALIR_CONFIG=2
DOCKER_BIN="${SIU_PROD_DOCKER_BIN:-docker}"
MAKE_BIN="${SIU_PROD_MAKE_BIN:-make}"
SHA_BIN="${SIU_PROD_SHA256SUM_BIN:-sha256sum}"
COMPOSE_ARGS=(-f "$PROD_ROOT/docker-compose.yml" -f "$PROD_ROOT/docker-compose.node.yml")
faltan=()

log() { printf '%s\n' "$*" >&2; }
compose() { "$DOCKER_BIN" compose "${COMPOSE_ARGS[@]}" "$@"; }

# Los validadores son los mismos que usa make setup; aquí no se escribe configuración.
# shellcheck source=scripts/setup.sh
. "$PROD_ROOT/scripts/setup.sh"

cargar_env_file() {
  local archivo="${SIU_PROD_ENV_FILE:-}" modo rc
  [[ -n "$archivo" ]] || return 0
  if [[ ! -f "$archivo" || ! -r "$archivo" ]]; then
    faltan+=("SIU_PROD_ENV_FILE: no existe o no es legible ($archivo); use secretos por entorno o archivo 0600.")
    return 0
  fi
  modo="$(stat -c %a "$archivo" 2>/dev/null || printf 'desconocido')"
  if [[ "$modo" != 600 ]]; then
    faltan+=("SIU_PROD_ENV_FILE: permisos $modo; se exige 0600 porque el archivo contiene secretos.")
    return 0
  fi
  if [[ "$archivo" == "$PROD_ROOT/"* ]] && command -v git >/dev/null 2>&1; then
    if ! git -C "$PROD_ROOT" check-ignore -q -- "$archivo"; then
      faltan+=("SIU_PROD_ENV_FILE: archivo versionable; debe estar git-ignorado para no subir secretos.")
      return 0
    fi
  fi
  set +u
  set -a
  . "$archivo"
  rc=$?
  set +a
  set -u
  [[ "$rc" -eq 0 ]] || faltan+=("SIU_PROD_ENV_FILE: sintaxis inválida; no se pudo cargar la configuración.")
}

verificar_backup() {
  local archivo="${SIU_PROD_BACKUP:-}" dir nombre
  if [[ -z "$archivo" ]]; then
    faltan+=("SIU_PROD_BACKUP=<dump>: se exige un backup previo con sidecar .sha256 verificado.")
    return 0
  fi
  if [[ ! -f "$archivo" || ! -s "$archivo" ]]; then
    faltan+=("SIU_PROD_BACKUP: dump no encontrado o vacío ($archivo).")
    return 0
  fi
  if [[ ! -f "$archivo.sha256" ]]; then
    faltan+=("SIU_PROD_BACKUP: falta el sidecar $archivo.sha256 (checksum obligatorio).")
    return 0
  fi
  dir="$(dirname "$archivo")"
  nombre="$(basename "$archivo")"
  if ! (cd "$dir" && "$SHA_BIN" -c --status "$nombre.sha256") >/dev/null 2>&1; then
    faltan+=("SIU_PROD_BACKUP: checksum no verificado en $archivo (sidecar .sha256 inválido o dump alterado).")
  fi
}

verificar_compose() {
  local patron
  for patron in \
    'read_only: true' \
    'cap_drop:' \
    'no-new-privileges:true' \
    'health/ready' \
    'condition: service_completed_successfully' \
    '127.0.0.1:${DEMO_APP_PORT'; do
    if ! grep -Fq -- "$patron" "$PROD_ROOT/docker-compose.yml"; then
      faltan+=("compose: falta '$patron' en docker-compose.yml; el perfil productivo está incompleto.")
    fi
  done
  if ! compose config -q >/dev/null 2>&1; then
    faltan+=("compose: 'docker compose -f docker-compose.yml -f docker-compose.node.yml config -q' falló; revise compose y secretos.")
  fi
}

preflight() {
  faltan=()
  cargar_env_file

  local confirm="${SIU_PROD_CONFIRM:-}" perfil="${SIU_PROD_PROFILE:-}" tls="${SIU_PROD_TLS:-}" semilla="${SIU_PROD_SEED:-0}"
  confirm="${confirm,,}"
  perfil="${perfil,,}"
  tls="${tls,,}"
  semilla="${semilla,,}"
  case "$confirm" in
    yes|true|1) ;;
    *) faltan+=("SIU_PROD_CONFIRM=yes: autorización local explícita requerida; sin ella no se inicia producción.") ;;
  esac
  case "$perfil" in
    production|prod) ;;
    *) faltan+=("SIU_PROD_PROFILE=production: se exige perfil productivo; el perfil demo no está permitido.") ;;
  esac
  case "${DEMO_PROFILE:-}" in
    ''|production|prod) ;;
    *) faltan+=("DEMO_PROFILE=${DEMO_PROFILE}: perfil demo heredado;Use SIU_PROD_PROFILE=production.") ;;
  esac
  case "$tls" in
    terminated) ;;
    *) faltan+=("SIU_PROD_TLS=terminated: TLS debe terminar en un proxy externo; compose solo publica loopback.") ;;
  esac
  if ! validar_url_https "${SIU_PROD_PUBLIC_URL:-}" >/dev/null 2>&1; then
    faltan+=("SIU_PROD_PUBLIC_URL=https://...: URL pública https requerida (no se promete TLS sin ella).")
  fi
  case "$semilla" in
    ''|0|no|false) ;;
    *) faltan+=("SIU_PROD_SEED: producción no ejecuta seeds demo; elimine la variable.") ;;
  esac

  # Defaults localhost: la API y el web solo se publican en loopback (compose ya lo fija).
  DEMO_DB_HOST="${DEMO_DB_HOST:-127.0.0.1}"
  DEMO_DB_PORT="${DEMO_DB_PORT:-55432}"
  DEMO_APP_PORT="${DEMO_APP_PORT:-8080}"
  DEMO_WEB_PORT="${DEMO_WEB_PORT:-8088}"
  export DEMO_DB_HOST DEMO_DB_PORT DEMO_APP_PORT DEMO_WEB_PORT
  if ! validar_identificador "${DEMO_DB_NAME:-}" DEMO_DB_NAME >/dev/null 2>&1; then
    faltan+=("DEMO_DB_NAME: nombre de base requerido (1-63 caracteres, letra o _, sin guiones).")
  fi
  case "${DEMO_DB_NAME:-}" in
    ''|campus_demo|siu_test|demo|postgres) faltan+=("DEMO_DB_NAME: valor vacío o demo; defina una base de producción.") ;;
  esac
  if ! validar_identificador "${DEMO_DB_USER:-}" DEMO_DB_USER >/dev/null 2>&1; then
    faltan+=("DEMO_DB_USER: usuario de base requerido (1-63 caracteres, letra o _, sin guiones).")
  fi
  case "${DEMO_DB_USER:-}" in
    ''|campus|siu_test|demo|postgres) faltan+=("DEMO_DB_USER: valor vacío o demo; defina un usuario de producción.") ;;
  esac
  local clave="${DEMO_DB_PASSWORD:-${SIU_DB_PASSWORD:-}}"
  if ! validar_password "$clave" >/dev/null 2>&1; then
    faltan+=("DEMO_DB_PASSWORD: secreto requerido por entorno o SIU_PROD_ENV_FILE 0600; 10-128 caracteres, nunca valores sintéticos.")
  fi
  if ! validar_puerto "$DEMO_DB_PORT" >/dev/null 2>&1; then faltan+=("DEMO_DB_PORT: puerto inválido (1-65535)."); fi
  if ! validar_puerto "$DEMO_APP_PORT" >/dev/null 2>&1; then faltan+=("DEMO_APP_PORT: puerto inválido (1-65535)."); fi
  if ! validar_puerto "$DEMO_WEB_PORT" >/dev/null 2>&1; then faltan+=("DEMO_WEB_PORT: puerto inválido (1-65535)."); fi
  if ! validar_puertos "$DEMO_DB_PORT" "$DEMO_APP_PORT" "$DEMO_WEB_PORT" >/dev/null 2>&1; then
    faltan+=("DEMO_DB_PORT/DEMO_APP_PORT/DEMO_WEB_PORT: los tres puertos deben ser distintos.")
  fi
  COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-}"
  if ! validar_profile "$COMPOSE_PROJECT_NAME" >/dev/null 2>&1; then
    faltan+=("COMPOSE_PROJECT_NAME: proyecto de compose requerido (1-32 caracteres, sin espacios).")
  fi
  case "${COMPOSE_PROJECT_NAME,,}" in
    ''|siu-demo|demo) faltan+=("COMPOSE_PROJECT_NAME: valor demo; producción exige un proyecto propio (ejemplo: siu-prod).") ;;
  esac
  export COMPOSE_PROJECT_NAME

  verificar_backup
  verificar_compose
  if ! "$MAKE_BIN" -n setup >/dev/null 2>&1; then
    faltan+=("make setup: target de configuración no disponible; prod reutiliza sus validadores antes de arrancar.")
  fi
}

fallar_preflight() {
  local mensaje
  log "prod: perfil productivo INCOMPLETO; no se inicia nada (exit $SALIR_CONFIG):"
  for mensaje in "${faltan[@]}"; do log "  - $mensaje"; done
  log "prod: corrija todas las líneas y reintente; compose, la base y los volúmenes siguen intactos."
  return "$SALIR_CONFIG"
}

ready_check() {
  local intentos="${SIU_PROD_READY_RETRIES:-6}" espera="${SIU_PROD_READY_DELAY:-3}" i=0
  case "$intentos" in ''|*[!0-9]*) intentos=6 ;; esac
  case "$espera" in ''|*[!0-9]*) espera=3 ;; esac
  while (( i < intentos )); do
    if compose exec -T app node -e '
      fetch("http://127.0.0.1:" + (process.env.PORT || 8080) + "/api/demo/v1/health/ready")
        .then((r) => { if (!r.ok) { console.error("HTTP " + r.status); process.exit(1); } })
        .catch(() => { console.error("sin respuesta de /ready"); process.exit(1); });
    ' >/dev/null 2>&1; then
      return 0
    fi
    i=$((i + 1))
    (( espera > 0 )) && sleep "$espera"
  done
  return 1
}

cmd_up() {
  preflight
  (( ${#faltan[@]} == 0 )) || fallar_preflight || return "$SALIR_CONFIG"
  log "prod: perfil productivo completo (sin seeds demo; secretos no mostrados)."
  if ! compose up -d --build --wait --wait-timeout "${SIU_PROD_WAIT_TIMEOUT:-300}"; then
    log "prod: compose no alcanzó healthy/ready; no se ejecuta seed."
    log "prod: diagnóstico: bash scripts/prod.sh logs"
    return 1
  fi
  if ! ready_check; then
    log "prod: /ready no respondió 200; el despliegue NO se declara listo y no se ejecuta seed."
    log "prod: diagnóstico: bash scripts/prod.sh logs"
    return 1
  fi
  log "prod: /health y /ready verificados; migración one-shot completada antes de la app."
  log "prod: despliegue verificado. API http://localhost:${DEMO_APP_PORT} | web http://localhost:${DEMO_WEB_PORT} | TLS en ${SIU_PROD_PUBLIC_URL} (proxy)."
  log "prod: DB 127.0.0.1:${DEMO_DB_PORT} sin publicar. Detener con 'bash scripts/prod.sh stop' (sin -v; conserva volúmenes)."
}

cmd_stop() {
  if ! compose down --remove-orphans; then
    log "prod: no se pudo bajar el stack; los volúmenes no se tocaron."
    return 1
  fi
  log "prod: stack detenido sin borrar volúmenes (down sin -v; sin seeds ni datos eliminados)."
}

cmd_logs() { compose logs --no-color --tail="${1:-100}"; }

self_test() {
  local tmp bin backup salida rc fallos=0
  tmp="$(mktemp -d /tmp/opencode/siu-prod-test.XXXXXX)" || { log "prod self-test: no se pudo crear temporal"; return 1; }
  trap 'rm -rf "$tmp"' EXIT
  bin="$tmp/bin"
  mkdir -p "$bin"
  export SIU_PROD_TEST_LOG="$tmp/stub.log"
  : >"$SIU_PROD_TEST_LOG"

  cat >"$bin/docker" <<'STUB'
#!/usr/bin/env bash
printf 'docker %s\n' "$*" >>"$SIU_PROD_TEST_LOG"
[[ "${1:-}" == compose ]] || exit 9
shift
case "$*" in
  *"config -q"*) exit 0 ;;
  *"up -d"*) exit 0 ;;
  *"exec -T app node"*) exit 0 ;;
  *"down --remove-orphans"*) exit 0 ;;
  *) exit 9 ;;
esac
STUB
  cat >"$bin/make" <<'STUB'
#!/usr/bin/env bash
printf 'make %s\n' "$*" >>"$SIU_PROD_TEST_LOG"
exit 0
STUB
  chmod +x "$bin/docker" "$bin/make"

  backup="$tmp/prod.dump"
  printf 'stub dump (sin datos reales)\n' >"$backup"
  (cd "$tmp" && sha256sum prod.dump >prod.dump.sha256)

  chk_rc() {
    local esperado="$1" nombre="$2" real="$3"
    if [[ "$real" -eq "$esperado" ]]; then
      echo "ok   $nombre (rc=$real)"
    else
      echo "FAIL $nombre: rc=$real, esperado=$esperado"
      tail -n 20 "$tmp/salida-$nombre.txt" 2>/dev/null
      fallos=$((fallos + 1))
    fi
  }
  chk_texto() {
    local nombre="$1" archivo="$2" modo="$3" texto="$4"
    if grep -Fq -- "$texto" "$archivo"; then
      [[ "$modo" == present ]] && echo "ok   $nombre: contiene '$texto'"
      [[ "$modo" == absent ]] && { echo "FAIL $nombre: no debía contener '$texto'"; fallos=$((fallos + 1)); }
    else
      [[ "$modo" == absent ]] && echo "ok   $nombre: sin '$texto'"
      [[ "$modo" == present ]] && { echo "FAIL $nombre: falta '$texto'"; fallos=$((fallos + 1)); }
    fi
  }
  ejecutar() {
    local nombre="$1" subcmd="${2:-}"
    shift 2
    env -i PATH="$PATH" HOME="${HOME:-/tmp}" \
      SIU_PROD_TEST_LOG="$SIU_PROD_TEST_LOG" \
      SIU_PROD_DOCKER_BIN="$bin/docker" SIU_PROD_MAKE_BIN="$bin/make" \
      SIU_PROD_READY_RETRIES=1 SIU_PROD_READY_DELAY=0 SIU_PROD_WAIT_TIMEOUT=5 \
      "$@" bash "$PROD_ROOT/scripts/prod.sh" $subcmd >"$tmp/salida-$nombre.txt" 2>&1
  }
  comunas=(
    SIU_PROD_CONFIRM=yes SIU_PROD_PROFILE=production SIU_PROD_TLS=terminated
    SIU_PROD_PUBLIC_URL=https://siu.ejemplo.invalid COMPOSE_PROJECT_NAME=siu-prod
    DEMO_DB_NAME=siu_prod DEMO_DB_USER=siu_prod DEMO_DB_PASSWORD=clave-sintetica-larga-2026
    SIU_PROD_BACKUP="$backup"
  )

  echo '== sintaxis y camino de fallo =='
  bash -n "$PROD_ROOT/scripts/prod.sh"
  chk_rc 0 'bash -n scripts/prod.sh' "$?"
  : >"$SIU_PROD_TEST_LOG"
  ejecutar incompleto ''
  chk_rc 2 'perfil incompleto' "$?"
  salida="$tmp/salida-incompleto.txt"
  for texto in SIU_PROD_CONFIRM SIU_PROD_PROFILE SIU_PROD_TLS SIU_PROD_PUBLIC_URL \
    DEMO_DB_NAME DEMO_DB_USER DEMO_DB_PASSWORD COMPOSE_PROJECT_NAME SIU_PROD_BACKUP 'no se inicia nada'; do
    chk_texto 'mensaje accionable' "$salida" present "$texto"
  done
  chk_texto 'sin inicio falso' "$salida" absent 'despliegue verificado'
  chk_texto 'sin compose up en fallo' "$SIU_PROD_TEST_LOG" absent 'up -d'
  chk_texto 'sin seed en fallo' "$SIU_PROD_TEST_LOG" absent 'seed'
  chk_texto 'secreto no impreso' "$salida" absent 'clave-sintetica-larga-2026'

  echo '== fallo puntual: TLS y backup =='
  : >"$SIU_PROD_TEST_LOG"
  printf 'dump modificado\n' >"$tmp/prod.dump"
  ejecutar tls_backup '' "${comunas[@]}" SIU_PROD_TLS=plain
  chk_rc 2 'TLS y backup inválidos' "$?"
  salida="$tmp/salida-tls_backup.txt"
  chk_texto 'nombre TLS faltante' "$salida" present 'SIU_PROD_TLS'
  chk_texto 'nombre backup faltante' "$salida" present 'SIU_PROD_BACKUP'
  chk_texto 'sin compose up en fallo parcial' "$SIU_PROD_TEST_LOG" absent 'up -d'
  (cd "$tmp" && sha256sum prod.dump >prod.dump.sha256)

  echo '== archivo de secretos con permisos laxos =='
  : >"$SIU_PROD_TEST_LOG"
  archivo_secrets="$tmp/prod.env"
  printf '%s\n' "${comunas[@]}" >"$archivo_secrets"
  chmod 644 "$archivo_secrets"
  ejecutar secretos '' SIU_PROD_ENV_FILE="$archivo_secrets"
  chk_rc 2 'archivo 0644 rechazado' "$?"
  chk_texto 'mensaje 0600' "$tmp/salida-secretos.txt" present '0600'

  echo '== camino de éxito simulado =='
  : >"$SIU_PROD_TEST_LOG"
  : >"$tmp/salida-exito.txt"
  ejecutar exito '' "${comunas[@]}"
  chk_rc 0 'perfil completo con stubs' "$?"
  salida="$tmp/salida-exito.txt"
  chk_texto 'sin éxito prometido antes de comprobar' "$salida" present 'perfil productivo completo'
  chk_texto 'ready verificado' "$salida" present 'despliegue verificado'
  chk_texto 'compose up' "$SIU_PROD_TEST_LOG" present 'up -d'
  chk_texto 'ready real' "$SIU_PROD_TEST_LOG" present 'exec -T app node'
  chk_texto 'sin seeds demo' "$SIU_PROD_TEST_LOG" absent 'seed'
  chk_texto 'secreto no impreso en éxito' "$salida" absent 'clave-sintetica-larga-2026'

  echo '== stop sin pérdida =='
  : >"$SIU_PROD_TEST_LOG"
  ejecutar parada stop
  chk_rc 0 'stop con stubs' "$?"
  chk_texto 'down sin volúmenes' "$tmp/salida-parada.txt" present 'sin borrar volúmenes'
  chk_texto 'down --remove-orphans' "$SIU_PROD_TEST_LOG" present 'down --remove-orphans'
  chk_texto 'sin -v' "$SIU_PROD_TEST_LOG" absent ' -v'
  chk_texto 'sin borrado de volumen' "$SIU_PROD_TEST_LOG" absent 'volume rm'

  trap - EXIT
  rm -rf "$tmp"
  if [[ "$fallos" -eq 0 ]]; then
    echo 'VEREDICTO=PASS'
    return 0
  fi
  echo "VEREDICTO=FAIL ($fallos)"
  return 1
}

case "${1:-}" in
  --self-test) self_test; exit $? ;;
  stop) cmd_stop; exit $? ;;
  logs) shift; cmd_logs "${1:-100}"; exit $? ;;
  ''|start|up) cmd_up; exit $? ;;
  *) log "prod: opción desconocida '$1'; use --self-test, stop, logs o sin argumentos."; exit "$SALIR_CONFIG" ;;
esac
