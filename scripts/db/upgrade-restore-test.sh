#!/usr/bin/env bash
# Prueba de upgrade / backup / restore sobre bases SINTETICAS clonadas. No escribe en la base origen.
#
# Uso:
#   SIU_DB_URL=postgresql://usuario@127.0.0.1:5432/siu_snap_v1100 \
#   SIU_REF_DB_URL=postgresql://usuario@127.0.0.1:5432/siu_ref_limpia \
#   SIU_QA_SCRATCH_DB_URL=postgresql://usuario@127.0.0.1:5432/siu_qa_restore \
#   SIU_QA_SINTETICO=1 scripts/db/upgrade-restore-test.sh [RUN_ID]
#
# Pasos:
#   1. Preflight SOLO LECTURA sobre la base origen (scripts/db/upgrade-preflight.sh).
#      exit 0 = sin faltantes o plan listo; exit 3 = decision humana (se registra y se corta: no se repara solo).
#   2. Backup restaurable pg_dump -Fc de la origen (la origen no se modifica).
#   3. Restore en una base de prueba DEDICADA (SIU_QA_SCRATCH_DB_URL). Debe existir y estar vacia.
#   4. Comparacion: esquema (pg_dump --schema-only) y conteos de filas de SIU_QA_TABLAS entre origen y restaurada.
#   5. Preflight dos veces sobre la restaurada: la salida debe ser identica (idempotencia de diagnostico).
#
# Codigos de salida: 0 todo OK; 2 entorno/configuracion; 3 decision humana; 4 diferencia de restore.
# Las URLs no se imprimen. Nada se ejecuta contra produccion: se exige SIU_QA_SINTETICO=1.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUN_ID="${1:-$(date -u +%Y%m%dT%H%M%SZ)-$$}"
EVID="$ROOT/.artifacts/$RUN_ID/upgrade"

fail() { echo "$*" >&2; exit "${2:-2}"; }

[[ "${SIU_QA_SINTETICO:-}" == "1" ]] || fail "exigido SIU_QA_SINTETICO=1 (solo bases sinteticas)"
for v in SIU_DB_URL SIU_REF_DB_URL SIU_QA_SCRATCH_DB_URL; do
  [[ -n "${!v:-}" ]] || fail "falta $v"
done
[[ "$SIU_QA_SCRATCH_DB_URL" != "$SIU_DB_URL" ]] || fail "la base de restore no puede ser la origen"
for bin in pg_dump pg_restore psql sha256sum; do
  command -v "$bin" >/dev/null || fail "falta herramienta $bin"
done
[[ ! -e "$EVID" ]] || fail "run $RUN_ID ya existe; evidencia inmutable"
mkdir -p "$EVID"

log() { echo "[$(date -u +%H:%M:%SZ)] $*" | tee -a "$EVID/pasos.log"; }

# 1. Preflight de solo lectura sobre la origen.
log "paso 1: preflight origen"
set +e
"$ROOT/scripts/db/upgrade-preflight.sh" --target-url "$SIU_DB_URL" --reference-url "$SIU_REF_DB_URL" \
  > "$EVID/preflight-1.txt" 2>&1
pf=$?
set -e
log "preflight exit=$pf"
if [[ $pf -eq 3 ]]; then
  log "decision humana requerida: se corta sin reparar"
  (cd "$EVID" && sha256sum ./* > sha256sums.txt)
  exit 3
fi
[[ $pf -eq 0 ]] || fail "preflight fallo exit=$pf (ver $EVID/preflight-1.txt)" 2

# 2. Backup restaurable de la origen (formato custom, con datos y constraints).
log "paso 2: backup"
pg_dump --format=custom --no-owner --file="$EVID/origen.dump" "$SIU_DB_URL"

# 3. Restore en base dedicada vacia.
log "paso 3: restore en base de prueba"
vacia="$(psql "$SIU_QA_SCRATCH_DB_URL" -tAc "select count(*) from information_schema.tables where table_schema='public'")"
[[ "$vacia" == "0" ]] || fail "la base de restore no esta vacia (tablas=$vacia)" 2
pg_restore --no-owner --exit-on-error --dbname="$SIU_QA_SCRATCH_DB_URL" "$EVID/origen.dump"

# 4. Comparacion de esquema y conteos.
log "paso 4: comparacion esquema y conteos"
# Se filtran las lineas \restrict/\unrestrict: pg_dump recientes les pone un token aleatorio por corrida.
# Expresion de CHECK normalizada: pg_restore recrea "= ANY (ARRAY[...])" con otro deparse (mismo predicado).
# Se comparan nombres de constraint, tipo de columna y restricciones en si, no el texto de la expresion.
normaliza() { grep -vE '^\\(un)?restrict ' | sed -E 's/ CHECK \(.*$/ CHECK <expr>/'; }
pg_dump --schema-only --no-owner "$SIU_DB_URL" | normaliza > "$EVID/esquema-origen.sql"
pg_dump --schema-only --no-owner "$SIU_QA_SCRATCH_DB_URL" | normaliza > "$EVID/esquema-restore.sql"
rc=0
if ! diff -u "$EVID/esquema-origen.sql" "$EVID/esquema-restore.sql" > "$EVID/esquema.diff"; then
  log "esquema distinto tras restore (ver esquema.diff)"
  rc=4
fi
: "${SIU_QA_TABLAS:?definir SIU_QA_TABLAS separado por espacios; sin lista no hay comparacion de datos}"
: > "$EVID/conteos.tsv"
for t in $SIU_QA_TABLAS; do
  # Nombre de tabla validado: solo identificadores simples.
  [[ "$t" =~ ^[a-z_][a-z0-9_]*$ ]] || fail "nombre de tabla invalido: $t" 2
  a="$(psql "$SIU_DB_URL" -tAc "select count(*) from $t")"
  b="$(psql "$SIU_QA_SCRATCH_DB_URL" -tAc "select count(*) from $t")"
  printf '%s\t%s\t%s\n' "$t" "$a" "$b" >> "$EVID/conteos.tsv"
  [[ "$a" == "$b" ]] || { log "conteo distinto en $t: $a vs $b"; rc=4; }
done

# 5. Diagnostico idempotente: dos preflight sobre la restaurada deben coincidir.
log "paso 5: preflight dos veces sobre restaurada"
set +e
"$ROOT/scripts/db/upgrade-preflight.sh" --target-url "$SIU_QA_SCRATCH_DB_URL" --reference-url "$SIU_REF_DB_URL" > "$EVID/preflight-2a.txt" 2>&1
"$ROOT/scripts/db/upgrade-preflight.sh" --target-url "$SIU_QA_SCRATCH_DB_URL" --reference-url "$SIU_REF_DB_URL" > "$EVID/preflight-2b.txt" 2>&1
set -e
cmp -s "$EVID/preflight-2a.txt" "$EVID/preflight-2b.txt" || { log "preflight no idempotente"; rc=4; }

# 6. Caso araucano (ADR 0017): V601/V602 preservando filas en la base restaurada de prueba (nunca en la origen).
#    Opcional: SIU_QA_TENANT=<tenant sintetico> activa el paso; SIU_QA_SEMBRAR_ARAUCANO=1 siembra filas antes.
#    Criterio: los conteos de las cuatro tablas araucano_* son iguales antes y despues, y todas las filas quedan en el tenant.
if [[ -n "${SIU_QA_TENANT:-}" ]]; then
  [[ "$SIU_QA_TENANT" =~ ^[A-Za-z0-9-]{1,32}$ ]] || fail "SIU_QA_TENANT invalido" 2
  log "paso 6: V601/V602 preservando filas araucano (tenant de prueba)"
  if [[ "${SIU_QA_SEMBRAR_ARAUCANO:-0}" == "1" ]]; then
    psql "$SIU_QA_SCRATCH_DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/scripts/db/seed-araucano-sintetico.sql" \
      || fail "siembra araucano fallo" 2
    log "siembra araucano sintetica aplicada en la base de prueba"
  fi
  ARAUCANO_TABLAS="araucano_institucion araucano_titulo araucano_fuente_registro araucano_exportacion"
  : > "$EVID/araucano-antes.tsv"
  for t in $ARAUCANO_TABLAS; do
    printf '%s\t%s\n' "$t" "$(psql "$SIU_QA_SCRATCH_DB_URL" -tAc "select count(*) from $t")" >> "$EVID/araucano-antes.tsv"
  done
  set +e
  psql "$SIU_QA_SCRATCH_DB_URL" -1 -X -v ON_ERROR_STOP=1 -c "SET siu.tenant = '$SIU_QA_TENANT'" \
    -f "$ROOT/scripts/db/v601-v602-preservando.sql" > "$EVID/preservando.log" 2>&1
  pr=$?
  set -e
  log "preservando exit=$pr (ver preservando.log)"
  if [[ $pr -ne 0 ]]; then
    rc=4
  else
    : > "$EVID/araucano-despues.tsv"
    while IFS=$'\t' read -r t antes; do
      despues="$(psql "$SIU_QA_SCRATCH_DB_URL" -tAc "select count(*) from $t" < /dev/null)"
      fuera="$(psql "$SIU_QA_SCRATCH_DB_URL" -tAc "select count(*) from $t where institucion is distinct from '$SIU_QA_TENANT'" < /dev/null)"
      printf '%s\t%s\t%s\t%s\n' "$t" "$antes" "$despues" "$fuera" >> "$EVID/araucano-despues.tsv"
      if [[ "$antes" != "$despues" || "$fuera" != "0" ]]; then
        log "araucano: $t antes=$antes despues=$despues fuera_de_tenant=$fuera"
        rc=4
      fi
    done < "$EVID/araucano-antes.tsv"
  fi
fi

(cd "$EVID" && sha256sum ./* > sha256sums.txt)
log "veredicto rc=$rc"
exit "$rc"
