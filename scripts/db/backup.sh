#!/usr/bin/env bash
# Backup consistente (pg_dump -Fc) con sha256 y validacion (pg_restore --list). No sobrescribe archivos.
# Uso: SIU_DB_NAME=<base> scripts/db/backup.sh <archivo-nuevo.dump>   (SIU_DB_URL para un origen externo explicito)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$ROOT/scripts/lib/seguro.sh"
source "$ROOT/scripts/lib/pgx.sh"
OUT="${1:-}"
DB="${SIU_DB_NAME:-siu_test}"
[[ -n "$OUT" && ! -e "$OUT" && ! -e "$OUT.sha256" ]] || { echo "uso: $0 <archivo-nuevo.dump>" >&2; exit 2; }
command -v sha256sum >/dev/null || { echo "falta sha256sum" >&2; exit 2; }
[[ "$DB" =~ ^[a-zA-Z0-9_]+$ ]] || { echo "nombre de base invalido" >&2; exit 2; }
mkdir -p "$(dirname "$OUT")"
if [[ -n "${SIU_DB_URL:-}" ]]; then
  pg_dump -Fc --no-owner --dbname="$SIU_DB_URL" --file="$OUT"
else
  pgx pg_dump -Fc --no-owner --dbname="$DB" > "$OUT"
fi
[[ -s "$OUT" ]] || { rm -f "$OUT"; echo "dump vacio" >&2; exit 1; }
if command -v pg_restore >/dev/null 2>&1; then pg_restore --list "$OUT" >/dev/null; else pgx pg_restore --list < "$OUT" >/dev/null; fi
(cd "$(dirname "$OUT")" && sha256sum "$(basename "$OUT")" > "$(basename "$OUT").sha256")
echo "backup OK: $OUT ($(stat -c %s "$OUT") bytes) sha256=$(cut -d' ' -f1 "$OUT.sha256")"
