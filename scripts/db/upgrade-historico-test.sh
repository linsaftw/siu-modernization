#!/usr/bin/env bash
# Upgrade historico V601 -> V602+ sobre datos sinteticos. Solo base propia upg_*; no usar con bases externas.
# Datos 100% sinteticos (scripts/db/fixtures): nunca conecta produccion ni usa datos personales reales.
# UN solo owner pesado a la vez: lock global en SIU_HEAVY_LOCK (default <git-common-dir>/siu-heavy.lock),
# compartido con dev.sh, Makefile y test-db.sh; DEV_HEAVY_HELD=1 es reentrante; sin lock en el timeout, exit 76.
# B3-W02B: primero se comprueba que sin autorizacion el migrador bloquea (exit 3, sin cambios parciales);
# despues se aplica el upgrade con backup sintetico verificado y confirmacion local explicita.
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
if [ "${DEV_HEAVY_HELD:-0}" != 1 ]; then
  command -v flock >/dev/null 2>&1 || { echo "upgrade-historico-test.sh: falta flock (exit 76)" >&2; exit 76; }
  case "$SIU_HEAVY_LOCK_TIMEOUT" in ''|*[!0-9]*) echo "upgrade-historico-test.sh: SIU_HEAVY_LOCK_TIMEOUT debe ser positivo (exit 76)" >&2; exit 76;; esac
  [ "$SIU_HEAVY_LOCK_TIMEOUT" -gt 0 ] || { echo "upgrade-historico-test.sh: SIU_HEAVY_LOCK_TIMEOUT debe ser positivo (exit 76)" >&2; exit 76; }
  mkdir -p "$(dirname "$SIU_HEAVY_LOCK")" 2>/dev/null || { echo "upgrade-historico-test.sh: no se pudo crear el directorio del lock (exit 76)" >&2; exit 76; }
  : >>"$SIU_HEAVY_LOCK" 2>/dev/null || { echo "upgrade-historico-test.sh: lock no escribible: $SIU_HEAVY_LOCK (exit 76)" >&2; exit 76; }
  exec 9>>"$SIU_HEAVY_LOCK"
  flock -w "$SIU_HEAVY_LOCK_TIMEOUT" 9 || { echo "upgrade-historico-test.sh: no se pudo tomar $SIU_HEAVY_LOCK en ${SIU_HEAVY_LOCK_TIMEOUT}s; otro owner pesado activo; no se espera ni se borra (exit 76)" >&2; exit 76; }
  export DEV_HEAVY_HELD=1
fi
D="upg_historico_$$"
B="upg_bloqueo_$$"
PG_CONTAINER="${PG_CONTAINER:-siu-test-pg}"
PSQL=(docker exec -i "$PG_CONTAINER" psql -U siu_test -X -q -v ON_ERROR_STOP=1)
CANON="$ROOT/backend-node/db/canonico"
FIXTURE="$ROOT/scripts/db/fixtures/v601-historico-sintetico.sql"
source "$ROOT/scripts/lib/seguro.sh"
SEED="$ROOT/scripts/db/fixtures/demo-seed-2027-v1.sql"
R="upg_restore_$$"
DUMP_DIR="$ROOT/.artifacts/upg-historico-$$"
mkdir -p "$DUMP_DIR"
trap 'soltar_db_propia "$B" "${PSQL[@]}"; soltar_db_propia "$R" "${PSQL[@]}"; soltar_db_propia "$D" "${PSQL[@]}"; rm -rf "$DUMP_DIR"' EXIT

export PGPASSWORD="${PGPASSWORD:-siu_test_local}"
export DATABASE_URL="${SIU_TEST_DB_BASE_URL:-postgresql://siu_test:siu_test_local@127.0.0.1:55432}/$D"
BASE_URL="${DATABASE_URL%/*}"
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
# Cobertura explicita de los huecos historicos V204 y V402 bajo la mayor version aplicada.
test "$("${PSQL[@]}" -d "$D" -Atc "SELECT count(*) FROM flyway_schema_history WHERE version IN ('204','402')")" = "2"

# 2) Datos sinteticos cargados sobre el esquema V601 (solo INSERTs).
"${PSQL[@]}" -d "$D" < "$FIXTURE"
antes_fuente="$("${PSQL[@]}" -d "$D" -Atc 'SELECT count(*) FROM araucano_fuente_registro')"
antes_export="$("${PSQL[@]}" -d "$D" -Atc 'SELECT count(*) FROM araucano_exportacion')"
test "$antes_fuente:$antes_export" = "2:1"

# 2b) Sin confirmacion: copia propia B con las mismas filas. Debe fallar con exit 3 y no tocar nada.
"${PSQL[@]}" -d postgres -c "CREATE DATABASE \"$B\" TEMPLATE \"$D\""
antes_bloqueo_hist="$("${PSQL[@]}" -d "$B" -Atc "SELECT string_agg(version, ',' ORDER BY installed_rank) FROM flyway_schema_history")"
antes_bloqueo_filas="$("${PSQL[@]}" -d "$B" -Atc "SELECT (SELECT count(*) FROM araucano_fuente_registro)||':'||(SELECT count(*) FROM araucano_exportacion)||':'||(SELECT count(*) FROM araucano_institucion)||':'||(SELECT count(*) FROM araucano_titulo)")"
bloqueo_log="$DUMP_DIR/bloqueo-sin-confirm.log"
set +e
env -u SIU_MIGRAR_CONFIRM -u SIU_MIGRAR_BACKUP -u CONFIRM -u BACKUP_VERIFICADO \
  DATABASE_URL="$BASE_URL/$B" node "$ROOT/scripts/db/migrar.mjs" > "$bloqueo_log" 2>&1
bloqueo_exit=$?
set -e
test "$bloqueo_exit" -eq 3 || { cat "$bloqueo_log" >&2; echo "ERROR: esperaba exit 3 sin confirmacion" >&2; exit 1; }
grep -q 'NO-MIGRAR' "$bloqueo_log"
test "$("${PSQL[@]}" -d "$B" -Atc "SELECT string_agg(version, ',' ORDER BY installed_rank) FROM flyway_schema_history")" = "$antes_bloqueo_hist"
test "$("${PSQL[@]}" -d "$B" -Atc "SELECT (SELECT count(*) FROM araucano_fuente_registro)||':'||(SELECT count(*) FROM araucano_exportacion)||':'||(SELECT count(*) FROM araucano_institucion)||':'||(SELECT count(*) FROM araucano_titulo)")" = "$antes_bloqueo_filas"
test "$("${PSQL[@]}" -d "$B" -Atc "SELECT count(*) FROM flyway_schema_history WHERE version='602'")" = "0"
test "$("${PSQL[@]}" -d "$B" -Atc "SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND column_name='institucion' AND table_name IN ('araucano_institucion','araucano_titulo')")" = "0"
echo "VEREDICTO_BLOQUEO=SIN_PERDIDA (exit=$bloqueo_exit, historial y filas intactos)"

# 3) Backup sintetico verificado + autorizacion local explicita; se aplica el upgrade completo (V602 y siguientes).
DUMP="$DUMP_DIR/pre-upgrade.dump"
SIU_DB_NAME="$D" bash "$ROOT/scripts/db/backup.sh" "$DUMP" >/dev/null
(cd "$DUMP_DIR" && sha256sum --quiet -c "$(basename "$DUMP").sha256")
upgrade_log="$DUMP_DIR/upgrade-confirmado.log"
SIU_MIGRAR_CONFIRM=PERDIDA_DATOS_ARAUCANO SIU_MIGRAR_BACKUP="$DUMP" \
  DATABASE_URL="$BASE_URL/$D" node "$ROOT/scripts/db/migrar.mjs" > "$upgrade_log" 2>&1
grep -q 'B3-W02-v601-v602-con-filas-confirmadas' "$upgrade_log"
# Perdida autorizada y auditada: V602 (backend-node/db/canonico/V602__araucano_catalogos_tenant.sql, lineas 6-7)
# borra araucano_fuente_registro y araucano_exportacion incondicionalmente; sus filas son solo demo sintetica.
# El assert post-upgrade es 0:0 frente a los 2:1 previos. Las columnas institucion (V601) siguen presentes.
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
DUMP="$DUMP_DIR/demo-completa.dump"
SIU_DB_NAME="$D" bash "$ROOT/scripts/db/backup.sh" "$DUMP" >/dev/null
bash "$ROOT/scripts/db/restore.sh" "$DUMP" "$R" >/dev/null
restaurado="$("${PSQL[@]}" -d "$R" -Atc "SELECT (SELECT count(*) FROM araucano_institucion)||':'||(SELECT count(*) FROM araucano_titulo)||':'||(SELECT count(*) FROM araucano_fuente_registro)||':'||(SELECT count(*) FROM araucano_exportacion)||':'||(SELECT count(*) FROM flyway_schema_history)")"
origen="$("${PSQL[@]}" -d "$D" -Atc "SELECT (SELECT count(*) FROM araucano_institucion)||':'||(SELECT count(*) FROM araucano_titulo)||':'||(SELECT count(*) FROM araucano_fuente_registro)||':'||(SELECT count(*) FROM araucano_exportacion)||':'||(SELECT count(*) FROM flyway_schema_history)")"
test "$restaurado" = "$origen" || { echo "restore no coincide: $restaurado vs $origen" >&2; exit 1; }
test "$(cut -d' ' -f1 "$DUMP.sha256")" = "$(sha256sum "$DUMP" | cut -d' ' -f1)"

echo "migraciones_canonicas=$total_migraciones; historico_hasta_601_filas=$hist_n; historico_versiones=$v_hist"
echo "seed_demo=demo-seed-2027-v1 conteos_inst:tit:fuente:export=$seed_b (idempotente=si); backup_restore=$restaurado (coincide=si)"
echo "conteos_antes=$antes_fuente:$antes_export; conteos_despues=$fuente:$exportaciones (V602 borra demo sintetica con backup verificado y confirmacion auditada)"
echo "columnas_institucion=$instituciones; flyway_filas=$total_hist; fallidas=$fallidas; v204_v402=2"
echo "rollback_forzado=sin_tabla_parcial(count=$parcial); versiones_tras_fallo_iguales=si"
echo "VEREDICTO=UPGRADE_HISTORICO_SINTETICO_OK"
