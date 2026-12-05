#!/usr/bin/env bash
# Upgrade historico V601 sobre fixture sintetico; no usar con bases externas.
# Ejecucion explicita: scripts/db/upgrade-historico-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
D="upg_historico_$$"
PG_CONTAINER="${PG_CONTAINER:-siu-test-pg}"
PSQL=(docker exec -i "$PG_CONTAINER" psql -U siu_test -X -q -v ON_ERROR_STOP=1)
source "$ROOT/scripts/lib/seguro.sh"
trap 'soltar_db_propia "$D" "${PSQL[@]}"' EXIT
"${PSQL[@]}" -d postgres -c "CREATE DATABASE \"$D\""
"${PSQL[@]}" -d "$D" < "$ROOT/scripts/db/fixtures/v601-historico-sintetico.sql"

antes_fuente="$("${PSQL[@]}" -d "$D" -Atc 'SELECT count(*) FROM araucano_fuente_registro')"
antes_export="$("${PSQL[@]}" -d "$D" -Atc 'SELECT count(*) FROM araucano_exportacion')"
test "$antes_fuente:$antes_export" = "2:1"

export PGPASSWORD="${PGPASSWORD:-siu_test_local}"
export DATABASE_URL="${SIU_TEST_DB_BASE_URL:-postgresql://siu_test:siu_test_local@127.0.0.1:55432}/$D"
[ -f "$ROOT/backend-node/dist/platform/db/migrador/index.js" ] || (cd "$ROOT/backend-node" && npx tsc -p tsconfig.build.json)
node "$ROOT/scripts/db/migrar.mjs"
fuente="$("${PSQL[@]}" -d "$D" -Atc 'SELECT count(*) FROM araucano_fuente_registro')"
exportaciones="$("${PSQL[@]}" -d "$D" -Atc 'SELECT count(*) FROM araucano_exportacion')"
instituciones="$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND column_name='institucion' AND table_name IN ('araucano_fuente_registro','araucano_exportacion')")"
versiones="$("${PSQL[@]}" -d "$D" -Atc "SELECT string_agg(version, ',' ORDER BY installed_rank) FROM flyway_schema_history")"
test "$fuente:$exportaciones:$instituciones" = "0:0:2"
test "$versiones" = "600,601,602"
fallo="upg_fallo_forzado_$$"
if "${PSQL[@]}" -d "$D" -v tabla="$fallo" <<'SQL'
BEGIN;
CREATE TABLE :"tabla" (id integer PRIMARY KEY);
INSERT INTO :"tabla" VALUES (1);
DO $$
BEGIN
    RAISE EXCEPTION 'fallo forzado para verificar rollback';
END
$$;
COMMIT;
SQL
then
    echo "ERROR: la migracion temporal debia fallar" >&2
    exit 1
fi
parcial="$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name='$fallo'")"
versiones_tras_fallo="$("${PSQL[@]}" -d "$D" -Atc "SELECT string_agg(version, ',' ORDER BY installed_rank) FROM flyway_schema_history")"
test "$parcial" = "0"
test "$versiones_tras_fallo" = "$versiones"
echo "conteos_iniciales=$antes_fuente:$antes_export; tras_upgrade=$fuente:$exportaciones; columnas_institucion=$instituciones; versiones=$versiones"
echo "rollback_forzado=sin_estado_parcial; versiones_tras_fallo=$versiones_tras_fallo"
echo "VEREDICTO=UPGRADE_HISTORICO_SINTETICO_OK"
