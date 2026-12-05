#!/usr/bin/env bash
# Upgrade/rollback de las migraciones Node V1500/V1510 sobre un CLON sintetico de siu_diff_java.
# Verifica: aplicar, conteos de tablas previas intactos, rollback U1510/U1500 sin perdida, reaplicar.
# Uso: scripts/db/upgrade-v1500-test.sh   (usa el contenedor siu-test-pg; no toca la base origen)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ORIGEN="${ORIGEN:-siu_diff_java}"; D="upg_v1500_$$"
psqlc() { docker exec -i siu-test-pg psql -U siu_test -q -v ON_ERROR_STOP=1 "$@"; }
source "$ROOT/scripts/lib/seguro.sh"
trap 'soltar_db_propia "$D" docker exec -i siu-test-pg psql -U siu_test -q' EXIT
psqlc -d postgres -c "CREATE DATABASE $D"
docker exec siu-test-pg bash -c "pg_dump -U siu_test $ORIGEN | psql -U siu_test -q -d $D" >/dev/null 2>&1
# conteo exacto (no estadistico) de las tablas ajenas a compat_*
conteos() {
  local t out=""
  for t in $(psqlc -d "$D" -Atc "select tablename from pg_tables where schemaname='public' and tablename not like 'compat%' order by 1"); do
    out+="$t=$(psqlc -d "$D" -Atc "select count(*) from \"$t\"");"
  done
  printf '%s' "$out"
}
tablas() { psqlc -d "$D" -Atc "select count(*) from pg_tables where schemaname='public'"; }
ANTES="$(conteos | md5sum | cut -c1-12)"; N0="$(tablas)"; FILAS="$(conteos | tr ';' '\n' | grep -c .)"
for f in V1500__compat_guarani_stores V1510__compat_cursos_semilla; do psqlc -d "$D" < "$ROOT/backend-node/db/migrations/$f.sql" >/dev/null; done
N1="$(tablas)"; DESPUES="$(conteos | md5sum | cut -c1-12)"
SEMILLA="$(psqlc -d "$D" -Atc "select count(*) from compat_cursos" 2>/dev/null || echo n/a)"
for f in U1510__compat_cursos_semilla U1500__compat_guarani_stores; do psqlc -d "$D" < "$ROOT/backend-node/db/rollback/$f.sql" >/dev/null; done
N2="$(tablas)"; TRAS_RB="$(conteos | md5sum | cut -c1-12)"
psqlc -d "$D" < "$ROOT/backend-node/db/migrations/V1500__compat_guarani_stores.sql" >/dev/null && REAPLICA=OK || REAPLICA=FALLA
echo "tablas_previas_verificadas=$FILAS tablas: $N0 -> $N1 -> (rollback) $N2 ; semilla_compat_curso=$SEMILLA"
echo "conteos_iguales_tras_aplicar=$([ "$ANTES" = "$DESPUES" ] && echo SI || echo NO) tras_rollback=$([ "$ANTES" = "$TRAS_RB" ] && echo SI || echo NO) reaplicar=$REAPLICA"
[ "$ANTES" = "$DESPUES" ] && [ "$ANTES" = "$TRAS_RB" ] && [ "$N0" = "$N2" ] && [ "$REAPLICA" = OK ] && echo VEREDICTO=SIN_PERDIDA || { echo VEREDICTO=REVISAR; exit 4; }
