#!/usr/bin/env bash
# Deja idempotente el E2E: borra inscripciones y borradores de las cuentas alumno.a* y recalcula cupo_ocupado.
# Uso: DB=siu_diff_java scripts/e2e/limpiar-alumnos-e2e.sh   (contenedor siu-test-pg, datos sinteticos)
set -euo pipefail
DB="${DB:-siu_diff_java}"
docker exec -i siu-test-pg psql -U siu_test -d "$DB" -q -v ON_ERROR_STOP=1 <<'SQL'
begin;
create temp table cuentas as select usuario from acc_usuario where usuario like 'alumno.a%';
delete from inscripcion_recibo where alumno_id in (select usuario from cuentas);
delete from inscripcion_idempotencia where alumno_id in (select usuario from cuentas);
delete from inscripcion_lista_espera where alumno_id in (select usuario from cuentas);
delete from inscripcion_solicitud where alumno_id in (select usuario from cuentas);
delete from preinscripcion_borrador where titular in (select usuario from cuentas);
update inscripcion_oferta o set cupo_ocupado = (select count(*) from inscripcion_solicitud s where s.oferta_id=o.oferta_id and s.estado='CONFIRMADA');
commit;
SQL
echo limpieza-ok
