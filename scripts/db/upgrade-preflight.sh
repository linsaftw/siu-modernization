#!/usr/bin/env bash
# Preflight de upgrade Flyway (ADR 0017). SOLO LECTURA: no escribe en ninguna base.
#
# Detecta migraciones faltantes bajo la mayor version aplicada (caso V204/V402/V601/V602
# bajo V1100), verifica que sus objetos no existan ya, cuenta filas que las migraciones
# destructivas van a borrar, e imprime el plan de reparacion (no lo ejecuta).
#
# Uso:
#   SIU_DB_URL='postgresql://usuario@host:5432/base' \
#   SIU_REF_DB_URL='postgresql://usuario@host:5432/base_referencia' \
#   SIU_TENANT_DEFAULT='TENANT' \
#     scripts/db/upgrade-preflight.sh [--target-url URL] [--reference-url URL] [--migrations DIR] [--tenant T]
#
# Filas araucano_* existentes: V601/V602 las borraria. Con SIU_TENANT_DEFAULT (o --tenant) valido, el plan
# usa scripts/db/v601-v602-preservando.sql (backfill al tenant, sin DELETE) en lugar de los archivos V601/V602.
# Sin tenant valido, exit 3. Los archivos V601/V602 no se editan.
#
# La base de referencia es una base limpia migrada con el mismo release. Solo se lee para
# copiar las filas de flyway_schema_history (checksum incluido). No se calcula ningun checksum.
#
# Codigos de salida:
#   0  sin faltantes, o plan impreso listo para ejecutar
#   2  error de entorno, historial con filas fallidas, o faltante sin fila en la referencia
#   3  decision humana requerida (objetos parciales, o filas que las migraciones van a borrar)
#
# Las URLs no se imprimen. Los datos son sinteticos en este repo.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MIG_DIR="$ROOT/backend/src/main/resources/db/migration"
TARGET_URL="${SIU_DB_URL:-}"
REF_URL="${SIU_REF_DB_URL:-}"
TENANT="${SIU_TENANT_DEFAULT:-}"
PRESERVANDO="$ROOT/scripts/db/v601-v602-preservando.sql"

while [ $# -gt 0 ]; do
  case "$1" in
    --target-url) TARGET_URL="$2"; shift 2 ;;
    --reference-url) REF_URL="$2"; shift 2 ;;
    --migrations) MIG_DIR="$2"; shift 2 ;;
    --tenant) TENANT="$2"; shift 2 ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) echo "argumento desconocido: $1" >&2; exit 2 ;;
  esac
done

command -v psql >/dev/null 2>&1 || { echo "falta psql en PATH" >&2; exit 2; }
[ -n "$TARGET_URL" ] || { echo "falta SIU_DB_URL o --target-url" >&2; exit 2; }
[ -d "$MIG_DIR" ] || { echo "no existe directorio de migraciones" >&2; exit 2; }

# Consulta de solo lectura. El argumento SQL es siempre del script, nunca de entrada externa.
q() {
  PGOPTIONS='-c default_transaction_read_only=on' \
    psql "$TARGET_URL" -X -A -t -v ON_ERROR_STOP=1 -c "$1"
}
qr() {
  [ -n "$REF_URL" ] || return 1
  PGOPTIONS='-c default_transaction_read_only=on' \
    psql "$REF_URL" -X -A -t -v ON_ERROR_STOP=1 -c "$1"
}

echo "== 1. Historial Flyway de la base destino"
HIST_EXISTE="$(q "select to_regclass('public.flyway_schema_history') is not null")"
echo "== Preflight del esquema observado"
q "select 'encoding=' || pg_encoding_to_char(encoding) || '; collation=' || datcollate || '; ctype=' || datctype from pg_database where datname=current_database()"
q "show timezone"
q "select 'extension=' || coalesce(string_agg(extname || ':' || extversion, ',' order by extname), '(ninguna)') from pg_extension"
q "select 'tables=' || coalesce(string_agg(table_name, ',' order by table_name), '(ninguna)') from information_schema.tables where table_schema='public'"
if [ "$HIST_EXISTE" != "t" ]; then
  echo "NO-MIGRAR: esquema desconocido; no hay flyway_schema_history."
  exit 3
fi

FILAS_FALLIDAS="$(q "select count(*) from flyway_schema_history where success = false")"
if [ "$FILAS_FALLIDAS" != "0" ]; then
  echo "hay $FILAS_FALLIDAS filas fallidas en el historial. Corregir con flyway repair del release actual antes de continuar."
  exit 2
fi

# Versiones aplicadas con exito, una por linea.
APLICADAS="$(q "select version from flyway_schema_history where version is not null and success = true order by installed_rank")"
MAX_APLICADA=0
for v in $APLICADAS; do
  n=$((10#$v))
  [ "$n" -gt "$MAX_APLICADA" ] && MAX_APLICADA=$n
done
echo "mayor version aplicada: V$MAX_APLICADA"
echo "versiones aplicadas: $(echo "$APLICADAS" | tr '\n' ' ')"
if [ "$MAX_APLICADA" -eq 0 ]; then
  echo "NO-MIGRAR: historial sin versiones reconocidas."
  exit 3
fi

echo
echo "== 2. Faltantes bajo la mayor version aplicada"
FALTANTES=()
for f in "$MIG_DIR"/V*__*.sql; do
  [ -e "$f" ] || continue
  base="$(basename "$f")"
  v="$(echo "$base" | sed -E 's/^V([0-9]+)__.*/\1/')"
  n=$((10#$v))
  if [ "$n" -lt "$MAX_APLICADA" ] && ! echo "$APLICADAS" | grep -qx "$n"; then
    FALTANTES+=("$n|$base|$f")
  fi
done

if [ "${#FALTANTES[@]}" -eq 0 ]; then
  echo "sin faltantes. Nada que reparar."
  exit 0
fi

DECISION=0
CON_FILAS_ARAUCANO=0
PRESERVAR=0
for item in "${FALTANTES[@]}"; do
  echo "faltante: V${item%%|*}  ($(echo "$item" | cut -d'|' -f2))"
done

echo
echo "== 3. Objetos que crea cada faltante (deben NO existir todavia)"
PLAN_PASOS=()
for item in "${FALTANTES[@]}"; do
  ver="${item%%|*}"
  rest="${item#*|}"
  base="${rest%%|*}"
  file="${rest#*|}"

  # Tablas y indices creados por el archivo.
  tablas="$(grep -oiE 'create table( if not exists)? [a-z_0-9]+' "$file" | awk '{print $NF}' | sort -u || true)"
  indices="$(grep -oiE 'create (unique )?index( if not exists)? [a-z_0-9]+' "$file" | awk '{print $NF}' | sort -u || true)"
  # Columnas agregadas: alter table X add column Y.
  columnas="$(grep -oiE 'alter table [a-z_0-9]+ +add column( if not exists)? [a-z_0-9]+' "$file" \
    | awk '{print $3" "$NF}' | sort -u || true)"
  # Tablas a las que se les agregan columnas o constraints o que se borran.
  alteradas="$(grep -oiE 'alter table( only)? [a-z_0-9]+' "$file" | awk '{print $NF}' | sort -u || true)"
  borradas="$(grep -oiE 'delete from [a-z_0-9]+' "$file" | awk '{print $NF}' | sort -u || true)"

  parcial=0
  for t in $tablas; do
    if [ "$(q "select to_regclass('public.$t') is not null")" = "t" ]; then
      echo "  V$ver: tabla $t YA EXISTE"; parcial=1
    else
      echo "  V$ver: tabla $t ausente (se creara)"
    fi
  done
  for i in $indices; do
    if [ "$(q "select to_regclass('public.$i') is not null")" = "t" ]; then
      echo "  V$ver: indice $i YA EXISTE"; parcial=1
    else
      echo "  V$ver: indice $i ausente"
    fi
  done
  while read -r tbl col; do
    [ -n "${tbl:-}" ] || continue
    if [ "$(q "select exists (select 1 from information_schema.columns where table_schema='public' and table_name='$tbl' and column_name='$col')")" = "t" ]; then
      echo "  V$ver: columna $tbl.$col YA EXISTE"; parcial=1
    else
      echo "  V$ver: columna $tbl.$col ausente (se agregara)"
    fi
  done <<< "$columnas"

  if [ "$parcial" -eq 1 ]; then
    echo "  V$ver: APLICACION PARCIAL detectada. Revision humana (ADR 0017)."
    DECISION=3
  fi

  echo "== 4. Filas que el faltante va a borrar (V$ver)"
  for t in $borradas; do
    if [ "$(q "select to_regclass('public.$t') is not null")" = "t" ]; then
      cant="$(q "select count(*) from $t")"
      echo "  DELETE FROM $t: $cant filas"
      if [ "$cant" != "0" ]; then
        if [ "$ver" = "601" ] || [ "$ver" = "602" ]; then
          CON_FILAS_ARAUCANO=1
        else
          DECISION=3
        fi
      fi
    fi
  done
  echo "  (tablas alteradas: $(echo "$alteradas" | tr '\n' ' '))"
  PLAN_PASOS+=("$ver|$base|$file")
done

echo
if [ "$CON_FILAS_ARAUCANO" -eq 1 ]; then
  # V601 y V602 van juntas en el script de preservacion: deben estar ambas como faltantes.
  if [[ "$TENANT" =~ ^[A-Za-z0-9-]{1,32}$ ]] && [ -f "$PRESERVANDO" ] \
     && printf '%s\n' "${PLAN_PASOS[@]}" | cut -d'|' -f1 | grep -qx 601 \
     && printf '%s\n' "${PLAN_PASOS[@]}" | cut -d'|' -f1 | grep -qx 602; then
    PRESERVAR=1
    echo "Filas araucano_* existentes: V601/V602 se aplican PRESERVANDO filas (sin DELETE), tenant $TENANT."
  else
    DECISION=3
  fi
fi
if [ "$DECISION" -eq 3 ]; then
  echo "DECISION REQUERIDA: hay aplicacion parcial, filas que las migraciones van a borrar sin tenant valido,"
  echo "o V601/V602 con filas sin ambas faltantes. No se imprime plan ejecutable. Ver ADR 0017."
  exit 3
fi

if [ -z "$REF_URL" ]; then
  echo "sin --reference-url no se puede generar el INSERT de flyway_schema_history."
  echo "Ejecutar de nuevo con SIU_REF_DB_URL apuntando a una base limpia del mismo release."
  exit 2
fi

echo "== 5. Plan de reparacion (imprimir; ejecutar en este orden)"
echo "# 5.0 backup (verificar antes de seguir)"
echo "pg_dump -Fc -f <ruta>/siu-pre-upgrade-\$(date +%Y%m%d%H%M).dump \"\$SIU_DB_URL\""
echo "pg_restore --list <ruta>/siu-pre-upgrade-....dump > /dev/null"
for item in "${PLAN_PASOS[@]}"; do
  ver="${item%%|*}"
  rest="${item#*|}"
  base="${rest%%|*}"
  file="${rest#*|}"
  if [ "$PRESERVAR" -eq 1 ]; then
    if [ "$ver" = "601" ]; then
      echo "# 5.601+602 aplicar en una transaccion preservando filas (ADR 0017; sin DELETE; tenant validado por el script)"
      echo "psql \"\$SIU_DB_URL\" -1 -X -v ON_ERROR_STOP=1 -c \"SET siu.tenant = '$TENANT'\" -f \"$PRESERVANDO\""
    else
      echo "# 5.$ver incluida en el paso 5.601+602 (preservando)"
    fi
    continue
  fi
  echo "# 5.$ver aplicar V$ver en una transaccion (sin BEGIN/COMMIT propios en el archivo)"
  echo "psql \"\$SIU_DB_URL\" -1 -v ON_ERROR_STOP=1 -X -f \"$file\""
done

echo "# 5.x filas de flyway_schema_history copiadas de la referencia (sin calcular checksums)"
for item in "${PLAN_PASOS[@]}"; do
  ver="${item%%|*}"
  sql="$(qr "select format('insert into flyway_schema_history (installed_rank, version, description, type, script, checksum, installed_by, execution_time, success) select coalesce(max(installed_rank),0)+1, %L, %L, %L, %L, %L, %L, %L, true from flyway_schema_history;', version, description, type, script, checksum, installed_by, execution_time) from flyway_schema_history where version = '$ver' and success = true")" || true
  if [ -z "$sql" ]; then
    echo "# ERROR: la referencia no tiene V$ver aplicada con exito. No seguir." >&2
    exit 2
  fi
  echo "$sql"
done
echo "# 5.z arrancar la app: el validate de Spring Boot debe pasar y una segunda arrancada no migra."
echo
echo "PLAN IMPRESO. Ninguna base fue modificada por este script."
exit 0
