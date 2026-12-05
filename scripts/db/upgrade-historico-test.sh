#!/usr/bin/env bash
# Upgrade historico V601 -> V602+ sobre datos sinteticos. Solo base propia upg_*; no usar con bases externas.
# Ejecucion explicita: flock /run/media/linsaftw/SDD/work/heavy.lock bash scripts/db/upgrade-historico-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
D="upg_historico_$$"
PG_CONTAINER="${PG_CONTAINER:-siu-test-pg}"
PSQL=(docker exec -i "$PG_CONTAINER" psql -U siu_test -X -q -v ON_ERROR_STOP=1)
CANON="$ROOT/backend-node/db/canonico"
FIXTURE="$ROOT/scripts/db/fixtures/v601-historico-sintetico.sql"
source "$ROOT/scripts/lib/seguro.sh"
SEED="$ROOT/scripts/db/fixtures/demo-seed-2027-v1.sql"
R="upg_restore_$$"
DUMP_DIR="$ROOT/.artifacts/upg-historico-$$"
trap 'soltar_db_propia "$R" "${PSQL[@]}"; soltar_db_propia "$D" "${PSQL[@]}"; rm -rf "$DUMP_DIR"' EXIT

export PGPASSWORD="${PGPASSWORD:-siu_test_local}"
export DATABASE_URL="${SIU_TEST_DB_BASE_URL:-postgresql://siu_test:siu_test_local@127.0.0.1:55432}/$D"
[ -f "$ROOT/backend-node/dist/platform/db/migrador/index.js" ] || (cd "$ROOT/backend-node" && npx tsc -p tsconfig.build.json)

total_migraciones="$(ls "$CANON" | grep -cE '^V[0-9]+__.+\.sql$')"
"${PSQL[@]}" -d postgres -c "CREATE DATABASE \"$D\""

# 1) Esquema historico: migraciones hasta V601 sobre DB nueva (sin V602+).
SIU_MIGRAR_HASTA=601 node "$ROOT/scripts/db/migrar.mjs"
v_hist="$("${PSQL[@]}" -d "$D" -Atc "SELECT string_agg(version, ',' ORDER BY installed_rank) FROM flyway_schema_history")"
hist_ultima="$("${PSQL[@]}" -d "$D" -Atc "SELECT version FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1")"
hist_n="$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM flyway_schema_history")"
test "$hist_ultima" = "601"
test "$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM flyway_schema_history WHERE version='602'")" = "0"

# 2) Datos sinteticos cargados sobre el esquema V601 (solo INSERTs).
"${PSQL[@]}" -d "$D" < "$FIXTURE"
antes_fuente="$("${PSQL[@]}" -d "$D" -Atc 'SELECT count(*) FROM araucano_fuente_registro')"
antes_export="$("${PSQL[@]}" -d "$D" -Atc 'SELECT count(*) FROM araucano_exportacion')"
test "$antes_fuente:$antes_export" = "2:1"

# 3) Upgrade completo (V602 y siguientes).
node "$ROOT/scripts/db/migrar.mjs"
# Perdida esperada y documentada: V602 (backend-node/db/canonico/V602__araucano_catalogos_tenant.sql, lineas 6-7)
# borra araucano_fuente_registro y araucano_exportacion incondicionalmente; sus filas son solo demo sintetica.
# Por eso el assert post-upgrade es 0:0 y no los 2:1 previos. Las columnas institucion (V601) siguen presentes.
fuente="$("${PSQL[@]}" -d "$D" -Atc 'SELECT count(*) FROM araucano_fuente_registro')"
exportaciones="$("${PSQL[@]}" -d "$D" -Atc 'SELECT count(*) FROM araucano_exportacion')"
instituciones="$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND column_name='institucion' AND table_name IN ('araucano_fuente_registro','araucano_exportacion')")"
versiones="$("${PSQL[@]}" -d "$D" -Atc "SELECT string_agg(version, ',' ORDER BY installed_rank) FROM flyway_schema_history")"
total_hist="$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM flyway_schema_history")"
fallidas="$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM flyway_schema_history WHERE NOT success")"
test "$fuente:$exportaciones:$instituciones" = "0:0:2"
test "$total_hist" = "$total_migraciones"
test "$fallidas" = "0"
test "$("${PSQL[@]}" -d "$D" -Atc "SELECT string_agg(version, ',' ORDER BY installed_rank) FROM flyway_schema_history WHERE version IN ('601','602')")" = "601,602"
test "$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM araucano_institucion")" = "0"
# Re-ejecutar el migrador no debe aplicar nada.
re="$(node "$ROOT/scripts/db/migrar.mjs")"
test "$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM flyway_schema_history")" = "$total_migraciones"

# 4) Rollback real: transaccion con CREATE + INSERT y fallo a mitad; la tabla no debe quedar.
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
    echo "ERROR: la transaccion temporal debia fallar" >&2
    exit 1
fi
parcial="$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name='$fallo'")"
versiones_tras_fallo="$("${PSQL[@]}" -d "$D" -Atc "SELECT string_agg(version, ',' ORDER BY installed_rank) FROM flyway_schema_history")"
test "$parcial" = "0"
test "$versiones_tras_fallo" = "$versiones"

# 5) Seed demo v1 posterior a V602: verificar checksum, aplicar dos veces (idempotente) y contar.
(cd "$ROOT/scripts/db/fixtures" && sha256sum --quiet -c "$(basename "$SEED").sha256")
seed_a="$("${PSQL[@]}" -d "$D" < "$SEED" >/dev/null && "${PSQL[@]}" -d "$D" -Atc "SELECT (SELECT count(*) FROM araucano_institucion)||':'||(SELECT count(*) FROM araucano_titulo)||':'||(SELECT count(*) FROM araucano_fuente_registro)||':'||(SELECT count(*) FROM araucano_exportacion)")"
"${PSQL[@]}" -d "$D" < "$SEED"
seed_b="$("${PSQL[@]}" -d "$D" -Atc "SELECT (SELECT count(*) FROM araucano_institucion)||':'||(SELECT count(*) FROM araucano_titulo)||':'||(SELECT count(*) FROM araucano_fuente_registro)||':'||(SELECT count(*) FROM araucano_exportacion)")"
test "$seed_a" = "$seed_b" || { echo "seed no idempotente: $seed_a vs $seed_b" >&2; exit 1; }
test "$seed_b" = "2:3:5:3"
test "$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM araucano_fuente_registro WHERE institucion='SINT02' AND alumno_id IN (SELECT alumno_id FROM araucano_fuente_registro WHERE institucion='SINT01')")" = "0"

# 6) Backup de la demo completa (pg_dump -Fc + sha256) y restore a base nueva propia; conteos deben coincidir.
mkdir -p "$DUMP_DIR"
DUMP="$DUMP_DIR/demo-completa.dump"
SIU_DB_NAME="$D" bash "$ROOT/scripts/db/backup.sh" "$DUMP" >/dev/null
bash "$ROOT/scripts/db/restore.sh" "$DUMP" "$R" >/dev/null
restaurado="$("${PSQL[@]}" -d "$R" -Atc "SELECT (SELECT count(*) FROM araucano_institucion)||':'||(SELECT count(*) FROM araucano_titulo)||':'||(SELECT count(*) FROM araucano_fuente_registro)||':'||(SELECT count(*) FROM araucano_exportacion)||':'||(SELECT count(*) FROM flyway_schema_history)")"
origen="$("${PSQL[@]}" -d "$D" -Atc "SELECT (SELECT count(*) FROM araucano_institucion)||':'||(SELECT count(*) FROM araucano_titulo)||':'||(SELECT count(*) FROM araucano_fuente_registro)||':'||(SELECT count(*) FROM araucano_exportacion)||':'||(SELECT count(*) FROM flyway_schema_history)")"
test "$restaurado" = "$origen" || { echo "restore no coincide: $restaurado vs $origen" >&2; exit 1; }
test "$(cut -d' ' -f1 "$DUMP.sha256")" = "$(sha256sum "$DUMP" | cut -d' ' -f1)"

echo "migraciones_canonicas=$total_migraciones; historico_hasta_601_filas=$hist_n; historico_versiones=$v_hist"
echo "seed_demo=demo-seed-2027-v1 conteos_inst:tit:fuente:export=$seed_b (idempotente=si); backup_restore=$restaurado (coincide=si)"
echo "conteos_iniciales=$antes_fuente:$antes_export; tras_upgrade=$fuente:$exportaciones (V602 borra demo sintetica, documentado); columnas_institucion=$instituciones; flyway_filas=$total_hist; fallidas=$fallidas"
echo "rollback_forzado=sin_tabla_parcial(count=$parcial); versiones_tras_fallo_iguales=si"
echo "VEREDICTO=UPGRADE_HISTORICO_SINTETICO_OK"
