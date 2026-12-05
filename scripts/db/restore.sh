#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$ROOT/scripts/lib/seguro.sh"
DUMP="${1:-}"
DB="${2:-}"
[[ -n "$DUMP" && -f "$DUMP" && -n "$DB" ]] || { echo "uso: $0 <archivo.dump> <base_nueva>" >&2; exit 2; }
nombre_db_propio "$DB" || { echo "nombre de base no permitido" >&2; exit 2; }
[[ -f "$DUMP.sha256" ]] || { echo "falta checksum" >&2; exit 2; }
sha256sum --quiet -c "$DUMP.sha256"
pg_restore --list "$DUMP" >/dev/null
if ! command -v psql >/dev/null || ! command -v createdb >/dev/null; then
  echo "faltan psql/createdb" >&2
  exit 2
fi
CONN=()
if [[ -n "${SIU_DB_ADMIN_URL:-}" ]]; then
  CONN=(--dbname="$SIU_DB_ADMIN_URL")
elif [[ -z "${PGHOST:-}" && -z "${PGHOSTADDR:-}" ]]; then
  # El contenedor de prueba expone PostgreSQL localmente; no se permite apuntar a un origen distinto.
  export PGHOST=127.0.0.1 PGPORT="${SIU_TEST_DB_PORT:-55432}" PGUSER=siu_test PGPASSWORD="${SIU_TEST_DB_PASSWORD:-siu_test_local}"
fi
# Base validada arriba; escapar comillas simples de SQL aunque la allowlist actual las excluye.
LITERAL_DB="${DB//\'/\'\'}"
EXISTE="$(psql "${CONN[@]}" --dbname=postgres -XAt -v ON_ERROR_STOP=1 -c "select 1 from pg_database where datname = '$LITERAL_DB'")"
[[ -z "$EXISTE" ]] || { echo "la base destino ya existe; no se sobrescribe" >&2; exit 2; }
createdb "${CONN[@]}" "$DB"
psql "${CONN[@]}" --dbname="$DB" -X -v ON_ERROR_STOP=1 -c 'select 1' >/dev/null
pg_restore --no-owner --exit-on-error --dbname="$DB" "$DUMP"
psql "${CONN[@]}" --dbname="$DB" -XAt -v ON_ERROR_STOP=1 -c \
  "select 'public_tables=' || count(*) from information_schema.tables where table_schema='public';" 
if HIST="$(psql "${CONN[@]}" --dbname="$DB" -XAt -v ON_ERROR_STOP=1 -c \
  "select 'history_rows=' || count(*) from flyway_schema_history;" 2>/dev/null)"; then
  echo "$HIST"
else
  echo "history_rows=unavailable"
fi
echo "restore OK: $DB"
