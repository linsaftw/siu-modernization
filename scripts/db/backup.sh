#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$ROOT/scripts/lib/seguro.sh"
OUT="${1:-}"
DB="${SIU_DB_NAME:-siu_test}"
[[ -n "$OUT" && ! -e "$OUT" && ! -e "$OUT.sha256" ]] || { echo "uso: $0 <archivo-nuevo.dump>" >&2; exit 2; }
command -v sha256sum >/dev/null || { echo "falta sha256sum" >&2; exit 2; }
[[ "$DB" =~ ^[a-zA-Z0-9_]+$ ]] || { echo "nombre de base invalido" >&2; exit 2; }
mkdir -p "$(dirname "$OUT")"
if [[ -n "${SIU_DB_URL:-}" ]]; then
  pg_dump -Fc --no-owner --dbname="$SIU_DB_URL" --file="$OUT"
elif [[ -n "${PGHOST:-}" || -n "${PGHOSTADDR:-}" ]]; then
  pg_dump -Fc --no-owner --dbname="$DB" --file="$OUT"
else
  docker exec siu-test-pg pg_dump -U siu_test -Fc --no-owner --dbname="$DB" > "$OUT"
fi
pg_restore --list "$OUT" >/dev/null
sha256sum "$OUT" > "$OUT.sha256"
echo "backup OK: $OUT"
