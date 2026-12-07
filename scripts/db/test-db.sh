#!/usr/bin/env bash
# PostgreSQL 17 de pruebas compartido. Un contenedor reutilizable: siu-test-pg.
# Uso:
#   scripts/db/test-db.sh up            crea siu-test-pg solo si no existe; arranca si esta parado
#   scripts/db/test-db.sh run CMD...    corre CMD con SIU_TEST_DB_ADMIN_URL definido (levanta antes)
# Sin down/rm/prune. Reutiliza un PostgreSQL existente si SIU_TEST_DB_ADMIN_URL ya viene en el entorno.
# UN solo owner pesado a la vez: lock global en SIU_HEAVY_LOCK (default <git-common-dir>/siu-heavy.lock),
# compartido con dev.sh, Makefile y upgrade-historico-test.sh; DEV_HEAVY_HELD=1 es reentrante; sin lock, exit 76.
# Las URLs no se imprimen. Solo bind a 127.0.0.1. Datos sinteticos.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SIU_HEAVY_LOCK="${SIU_HEAVY_LOCK:-}"
SIU_HEAVY_LOCK_TIMEOUT="${SIU_HEAVY_LOCK_TIMEOUT:-5}"
if [ -z "$SIU_HEAVY_LOCK" ]; then
  common="$(git -C "$ROOT" rev-parse --git-common-dir 2>/dev/null || true)"
  case "$common" in
    "") SIU_HEAVY_LOCK="$ROOT/.artifacts/heavy.lock" ;;
    /*) SIU_HEAVY_LOCK="$common/siu-heavy.lock" ;;
    *)  SIU_HEAVY_LOCK="$ROOT/$common/siu-heavy.lock" ;;
  esac
fi
tomar_lock() {
  [ "${DEV_HEAVY_HELD:-0}" = 1 ] && return 0
  command -v flock >/dev/null 2>&1 || { echo "test-db.sh: falta flock (exit 76)" >&2; exit 76; }
  case "$SIU_HEAVY_LOCK_TIMEOUT" in ''|*[!0-9]*) echo "test-db.sh: SIU_HEAVY_LOCK_TIMEOUT debe ser positivo (exit 76)" >&2; exit 76;; esac
  [ "$SIU_HEAVY_LOCK_TIMEOUT" -gt 0 ] || { echo "test-db.sh: SIU_HEAVY_LOCK_TIMEOUT debe ser positivo (exit 76)" >&2; exit 76; }
  mkdir -p "$(dirname "$SIU_HEAVY_LOCK")" 2>/dev/null || { echo "test-db.sh: no se pudo crear el directorio del lock (exit 76)" >&2; exit 76; }
  : >>"$SIU_HEAVY_LOCK" 2>/dev/null || { echo "test-db.sh: lock no escribible: $SIU_HEAVY_LOCK (exit 76)" >&2; exit 76; }
  exec 9>>"$SIU_HEAVY_LOCK"
  flock -w "$SIU_HEAVY_LOCK_TIMEOUT" 9 || { echo "test-db.sh: no se pudo tomar $SIU_HEAVY_LOCK en ${SIU_HEAVY_LOCK_TIMEOUT}s; otro owner pesado activo; no se espera ni se borra (exit 76)" >&2; exit 76; }
  export DEV_HEAVY_HELD=1
}
NOMBRE="${SIU_TEST_PG_NAME:-siu-test-pg}"
PUERTO="${SIU_TEST_PG_PORT:-55432}"
USUARIO="siu_test"
CLAVE="${SIU_TEST_PG_PASSWORD:-siu_test_local}"
IMAGEN="postgres:17"

up() {
  if [[ -n "${SIU_TEST_DB_ADMIN_URL:-}" ]]; then
    echo "reutilizando PostgreSQL indicado por SIU_TEST_DB_ADMIN_URL"
    return 0
  fi
  local estado
  if estado="$(docker inspect -f "{{.State.Status}}" "$NOMBRE" 2>/dev/null)" && [[ -n "$estado" ]]; then :; else estado=ausente; fi
  case "$estado" in
    running) echo "$NOMBRE ya corre" ;;
    ausente)
      docker run -d --name "$NOMBRE" -e POSTGRES_USER="$USUARIO" -e POSTGRES_PASSWORD="$CLAVE" \
        -e POSTGRES_DB=postgres -p "127.0.0.1:${PUERTO}:5432" "$IMAGEN" >/dev/null
      echo "$NOMBRE creado en 127.0.0.1:${PUERTO}" ;;
    *) docker start "$NOMBRE" >/dev/null && echo "$NOMBRE arrancado" ;;
  esac
  for _ in $(seq 1 60); do
    if docker exec "$NOMBRE" pg_isready -U "$USUARIO" -q 2>/dev/null; then return 0; fi
    sleep 1
  done
  echo "$NOMBRE no quedo listo" >&2
  return 1
}

admin_url() {
  if [[ -n "${SIU_TEST_DB_ADMIN_URL:-}" ]]; then
    printf '%s' "$SIU_TEST_DB_ADMIN_URL"
  else
    printf 'postgres://%s:%s@127.0.0.1:%s/postgres' "$USUARIO" "$CLAVE" "$PUERTO"
  fi
}

case "${1:-}" in
  up) up ;;
  run)
    shift
    export NOMBRE PUERTO USUARIO CLAVE IMAGEN SIU_HEAVY_LOCK
    tomar_lock
    exec bash -c "$(declare -f up admin_url); up && SIU_TEST_DB_ADMIN_URL=\"\$(admin_url)\" \"\$@\"" _ "$@"
    ;;
  *) echo "uso: $0 up | run CMD..." >&2; exit 2 ;;
esac
