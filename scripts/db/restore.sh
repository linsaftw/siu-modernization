#!/usr/bin/env bash
# Restore NO destructivo: solo a una base nueva con nombre propio; verifica sha256 y valida el dump antes.
# Uso: scripts/db/restore.sh <archivo.dump> <base_nueva>   (p.ej. limpio_123, upg_x, siu_<run>_<8hex>)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$ROOT/scripts/lib/seguro.sh"
source "$ROOT/scripts/lib/pgx.sh"
DUMP="${1:-}"; DB="${2:-}"
[[ -n "$DUMP" && -f "$DUMP" && -n "$DB" ]] || { echo "uso: $0 <archivo.dump> <base_nueva>" >&2; exit 2; }
nombre_db_propio "$DB" || { echo "nombre de base no permitido: $DB" >&2; exit 2; }
[[ -f "$DUMP.sha256" ]] || { echo "falta checksum $DUMP.sha256" >&2; exit 2; }
(cd "$(dirname "$DUMP")" && sha256sum --quiet -c "$(basename "$DUMP").sha256") || { echo "checksum NO coincide" >&2; exit 1; }
pgx pg_restore --list < "$DUMP" >/dev/null
EXISTE="$(pgx psql -d postgres -XAt -v ON_ERROR_STOP=1 -c "select 1 from pg_database where datname = '${DB//\'/\'\'}'")"
[[ -z "$EXISTE" ]] || { echo "la base destino ya existe; no se sobrescribe" >&2; exit 2; }
pgx psql -d postgres -X -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$DB\"" >/dev/null
pgx pg_restore --no-owner --exit-on-error --dbname="$DB" < "$DUMP"
pgx psql -d "$DB" -XAt -v ON_ERROR_STOP=1 -c "select 'public_tables=' || count(*) from information_schema.tables where table_schema='public'"
if HIST="$(pgx psql -d "$DB" -XAt -v ON_ERROR_STOP=1 -c "select 'history_rows=' || count(*) from flyway_schema_history" 2>/dev/null)"; then echo "$HIST"; else echo "history_rows=unavailable"; fi
echo "restore OK: $DB"
