#!/usr/bin/env bash
# PostgreSQL 17 de pruebas compartido. Un contenedor reutilizable: siu-test-pg.
# Uso:
#   scripts/db/test-db.sh up            crea siu-test-pg solo si no existe; arranca si esta parado
#   scripts/db/test-db.sh run CMD...    corre CMD con SIU_TEST_DB_ADMIN_URL definido (levanta antes)
# Sin down/rm/prune. Reutiliza un PostgreSQL existente si SIU_TEST_DB_ADMIN_URL ya viene en el entorno.
# Las URLs no se imprimen. Solo bind a 127.0.0.1. Datos sinteticos.
set -euo pipefail

NOMBRE="${SIU_TEST_PG_NAME:-siu-test-pg}"
PUERTO="${SIU_TEST_PG_PORT:-55432}"
USUARIO="siu_test"
CLAVE="${SIU_TEST_PG_PASSWORD:-siu_test_local}"
IMAGEN="postgres:17"
LOCK="${SIU_DB_LOCK:-/run/media/linsaftw/SDD/work/heavy.lock}"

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
    export NOMBRE PUERTO USUARIO CLAVE IMAGEN
    exec flock "$LOCK" bash -c "$(declare -f up admin_url); up && SIU_TEST_DB_ADMIN_URL=\"\$(admin_url)\" \"\$@\"" _ "$@"
    ;;
  *) echo "uso: $0 up | run CMD..." >&2; exit 2 ;;
esac
