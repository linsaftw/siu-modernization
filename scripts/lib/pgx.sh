#!/usr/bin/env bash
# Cliente PostgreSQL portable (B2). Uso: source; pgx <binario> [args...]; pgx_stdin <binario> [args...] < archivo
# Con PGHOST definido y el binario en el host, usa el host. Si no, ejecuta dentro del contenedor de pruebas
# (SIU_PG_CONTAINER, por defecto siu-test-pg). Nunca apunta a un origen distinto sin PGHOST explicito.
PG_CONTAINER="${SIU_PG_CONTAINER:-siu-test-pg}"
PG_USER="${SIU_TEST_DB_USER:-siu_test}"
_pg_host() { [[ -n "${PGHOST:-}${PGHOSTADDR:-}" ]] && command -v "$1" >/dev/null 2>&1; }
pgx() {
  local bin="$1"; shift
  if _pg_host "$bin"; then "$bin" "$@"; else docker exec -i "$PG_CONTAINER" "$bin" -U "$PG_USER" "$@"; fi
}
