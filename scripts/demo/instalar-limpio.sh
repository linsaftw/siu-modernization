#!/usr/bin/env bash
# Prueba de checkout limpio: clona HEAD, npm ci, tsc, build, DB vacia + migraciones V*.sql (Java y Node),
# siembra, arranca Node y verifica /csrf + login real. Usa el PG compartido siu-test-pg. Sin tocar el repo.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
W="${W:-$(mktemp -d)}"; DB="limpio_$$"; PORT="${PORT:-18400}"
PGX() { docker exec -i siu-test-pg psql -U siu_test -q -v ON_ERROR_STOP=1 "$@"; }
source "$ROOT/scripts/lib/seguro.sh"
trap 'matar_pid_propio "${PID:-}" "dist/main.js"; soltar_db_propia "$DB" docker exec -i siu-test-pg psql -U siu_test -q' EXIT
git clone -q "$ROOT" "$W/repo"; cd "$W/repo"; echo "sha=$(git rev-parse --short=12 HEAD)"
( cd backend-node && npm ci --no-audit --no-fund >/dev/null 2>&1 && npx tsc --noEmit -p tsconfig.json && npm run build >/dev/null 2>&1 ) && echo "ci+tsc+build OK"
PGX -d postgres -c "CREATE DATABASE $DB"
for f in $(ls backend/src/main/resources/db/migration/V*.sql backend-node/db/migrations/V*.sql | awk -F'/V' '{n=$NF; sub(/__.*/,"",n); print n"\t"$0}' | sort -n | cut -f2); do PGX -d "$DB" < "$f" >/dev/null; done
echo "migraciones OK ($(PGX -d "$DB" -Atc "select count(*) from pg_tables where schemaname='public'") tablas)"
export DATABASE_URL="postgres://siu_test:siu_test_local@127.0.0.1:55432/$DB"
node scripts/demo/sembrar.mjs
( cd backend-node && NODE_ENV=production HOST=127.0.0.1 PORT=$PORT node dist/main.js >"$W/node.log" 2>&1 & echo $! >"$W/pid" ); PID=$(cat "$W/pid")
for i in $(seq 1 30); do curl -sf "http://127.0.0.1:$PORT/api/demo/v1/acceso/csrf" >/dev/null && break; sleep 1; done
J=$(curl -s -c "$W/c" "http://127.0.0.1:$PORT/api/demo/v1/acceso/csrf"); T=$(jq -r .token <<<"$J"); H=$(jq -r .nombreCabecera <<<"$J")
R=$(curl -s -b "$W/c" -c "$W/c" -o /dev/null -w '%{http_code}' -H "$H: $T" -H 'content-type: application/json' -d '{"usuario":"alumno.a","clave":"Clave-Sintetica-2027!"}' "http://127.0.0.1:$PORT/api/demo/v1/acceso/sesiones")
S=$(curl -s -b "$W/c" -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/api/demo/v1/catalogo/carreras")
echo "login=$R carreras=$S"; [ "$R" = 200 ] && [ "$S" = 200 ] && echo VEREDICTO=PASS || { echo VEREDICTO=FAIL; tail -5 "$W/node.log"; exit 4; }
