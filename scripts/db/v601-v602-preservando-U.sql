-- Rollback de scripts/db/v601-v602-preservando.sql: vuelve al esquema previo a V601/V602.
-- Conserva las filas. Aborta si hay mas de una institucion (el esquema previo tiene PK globales).
-- Ejecutar: psql "$SIU_DB_URL" -1 -X -v ON_ERROR_STOP=1 -f scripts/db/v601-v602-preservando-U.sql
-- Tambien quita las filas de flyway_schema_history de V601 y V602 (si existen).
-- Rollback operativo completo: restaurar el pg_dump -Fc previo (ADR 0017).

DO $guardas$
DECLARE
    n bigint;
BEGIN
    SELECT count(*) INTO n FROM (
        SELECT institucion FROM araucano_institucion
        UNION SELECT institucion FROM araucano_titulo
        UNION SELECT institucion FROM araucano_fuente_registro
        UNION SELECT institucion FROM araucano_exportacion
    ) s;
    IF n > 1 THEN
        RAISE EXCEPTION 'hay % instituciones distintas: el rollback colisionaria PK globales; exportar por tenant', n;
    END IF;
END
$guardas$;

ALTER TABLE araucano_institucion DROP CONSTRAINT araucano_institucion_pk;
ALTER TABLE araucano_institucion DROP COLUMN institucion;
ALTER TABLE araucano_institucion ADD CONSTRAINT araucano_institucion_pkey PRIMARY KEY (codigo);

ALTER TABLE araucano_titulo DROP CONSTRAINT araucano_titulo_pk;
ALTER TABLE araucano_titulo DROP COLUMN institucion;
ALTER TABLE araucano_titulo ADD CONSTRAINT araucano_titulo_pkey PRIMARY KEY (codigo);

ALTER TABLE araucano_fuente_registro DROP CONSTRAINT araucano_fuente_unica;
ALTER TABLE araucano_fuente_registro DROP COLUMN institucion;
ALTER TABLE araucano_fuente_registro
    ADD CONSTRAINT araucano_fuente_unica UNIQUE (periodo_anio, archivo, alumno_id, seq);

ALTER TABLE araucano_exportacion DROP CONSTRAINT araucano_export_unica;
ALTER TABLE araucano_exportacion DROP COLUMN institucion;
ALTER TABLE araucano_exportacion
    ADD CONSTRAINT araucano_export_unica UNIQUE (periodo_anio, archivo, layout_version, codificacion);

DO $historial$
BEGIN
    IF to_regclass('public.flyway_schema_history') IS NOT NULL THEN
        DELETE FROM flyway_schema_history WHERE version IN ('601', '602');
    END IF;
END
$historial$;
