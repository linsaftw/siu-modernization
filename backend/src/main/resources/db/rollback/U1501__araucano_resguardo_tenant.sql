-- U1501: rollback PRESERVANDO de V601/V602 (araucano por tenant) hacia el esquema V600 (sin institucion).
-- Reemplaza, para instalaciones con datos, a U601/U602 que hacian DELETE (ver docs/qa/UPGRADE-V601-2026-12-04.md).
-- Regla: ninguna fila se borra. Cada fila que no pertenece al tenant principal se MUEVE a la tabla
-- araucano_<tabla>_resguardo (misma estructura + resguardo_en), porque el esquema V600 tiene PK globales
-- (codigo) y dos tenants con el mismo codigo no caben en la misma tabla.
-- Tenant principal: GUC siu.tenant_principal si esta definido; si no, la unica institucion presente.
--   Con varios tenants y sin GUC el script aborta (nada se modifica): revision humana, nunca perdida.
-- Ejecutar en una transaccion: psql "$SIU_DB_URL" -1 -X -v ON_ERROR_STOP=1 -c "SET siu.tenant_principal = 'TENANT'" -f <este archivo>
-- Tambien quita las filas 601/602 de flyway_schema_history. Datos sinteticos unicamente.

-- 0. Guardas: V601/V602 aplicadas (columna institucion en las 4 tablas) y resguardos inexistentes.
DO $guardas$
DECLARE
    n bigint;
BEGIN
    SELECT count(DISTINCT table_name) INTO n FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'institucion'
      AND table_name IN ('araucano_institucion', 'araucano_titulo', 'araucano_fuente_registro', 'araucano_exportacion');
    IF n <> 4 THEN
        RAISE EXCEPTION 'U1501 espera columna institucion en las 4 tablas araucano (hay %): V601/V602 no aplicadas o parcial', n;
    END IF;
    IF to_regclass('public.araucano_institucion_resguardo') IS NOT NULL
       OR to_regclass('public.araucano_titulo_resguardo') IS NOT NULL
       OR to_regclass('public.araucano_fuente_registro_resguardo') IS NOT NULL
       OR to_regclass('public.araucano_exportacion_resguardo') IS NOT NULL THEN
        RAISE EXCEPTION 'U1501: ya existe una tabla araucano_*_resguardo: revision humana antes de revertir';
    END IF;
    SELECT count(*) INTO n FROM (
        SELECT institucion FROM araucano_institucion
        UNION SELECT institucion FROM araucano_titulo
        UNION SELECT institucion FROM araucano_fuente_registro
        UNION SELECT institucion FROM araucano_exportacion
    ) s;
    IF n > 1 AND nullif(current_setting('siu.tenant_principal', true), '') IS NULL THEN
        RAISE EXCEPTION 'U1501: % instituciones distintas y falta SET siu.tenant_principal = ''<tenant>'' (no se modifica nada)', n;
    END IF;
END
$guardas$;

-- 1. Tenant principal (una fila temporal) y conteos previos para verificar al final.
CREATE TEMP TABLE siu_u1501_principal AS
SELECT coalesce(
    nullif(current_setting('siu.tenant_principal', true), ''),
    (SELECT min(institucion) FROM (
        SELECT institucion FROM araucano_institucion
        UNION SELECT institucion FROM araucano_titulo
        UNION SELECT institucion FROM araucano_fuente_registro
        UNION SELECT institucion FROM araucano_exportacion) s)
) AS tenant;

CREATE TEMP TABLE siu_u1501_conteo AS
SELECT 'araucano_institucion'::text AS tabla, count(*) AS filas FROM araucano_institucion
UNION ALL SELECT 'araucano_titulo', count(*) FROM araucano_titulo
UNION ALL SELECT 'araucano_fuente_registro', count(*) FROM araucano_fuente_registro
UNION ALL SELECT 'araucano_exportacion', count(*) FROM araucano_exportacion;

-- 2. Resguardos: misma estructura que la tabla con tenant + resguardo_en.
CREATE TABLE araucano_institucion_resguardo (LIKE araucano_institucion INCLUDING DEFAULTS);
CREATE TABLE araucano_titulo_resguardo (LIKE araucano_titulo INCLUDING DEFAULTS);
CREATE TABLE araucano_fuente_registro_resguardo (LIKE araucano_fuente_registro INCLUDING DEFAULTS);
CREATE TABLE araucano_exportacion_resguardo (LIKE araucano_exportacion INCLUDING DEFAULTS);
ALTER TABLE araucano_institucion_resguardo ADD COLUMN resguardo_en timestamptz NOT NULL DEFAULT now();
ALTER TABLE araucano_titulo_resguardo ADD COLUMN resguardo_en timestamptz NOT NULL DEFAULT now();
ALTER TABLE araucano_fuente_registro_resguardo ADD COLUMN resguardo_en timestamptz NOT NULL DEFAULT now();
ALTER TABLE araucano_exportacion_resguardo ADD COLUMN resguardo_en timestamptz NOT NULL DEFAULT now();

-- 3. Mover (no borrar) lo que no es del tenant principal. Hijos primero.
WITH m AS (
    DELETE FROM araucano_fuente_registro
    WHERE institucion IS DISTINCT FROM (SELECT tenant FROM siu_u1501_principal)
    RETURNING *)
INSERT INTO araucano_fuente_registro_resguardo SELECT m.* FROM m;

WITH m AS (
    DELETE FROM araucano_exportacion
    WHERE institucion IS DISTINCT FROM (SELECT tenant FROM siu_u1501_principal)
    RETURNING *)
INSERT INTO araucano_exportacion_resguardo SELECT m.* FROM m;

WITH m AS (
    DELETE FROM araucano_titulo
    WHERE institucion IS DISTINCT FROM (SELECT tenant FROM siu_u1501_principal)
    RETURNING *)
INSERT INTO araucano_titulo_resguardo SELECT m.* FROM m;

WITH m AS (
    DELETE FROM araucano_institucion
    WHERE institucion IS DISTINCT FROM (SELECT tenant FROM siu_u1501_principal)
    RETURNING *)
INSERT INTO araucano_institucion_resguardo SELECT m.* FROM m;

-- 4. Esquema V600 sobre las filas del tenant principal (ahora unicas por codigo).
ALTER TABLE araucano_exportacion DROP CONSTRAINT araucano_export_unica;
ALTER TABLE araucano_exportacion DROP COLUMN institucion;
ALTER TABLE araucano_exportacion
    ADD CONSTRAINT araucano_export_unica UNIQUE (periodo_anio, archivo, layout_version, codificacion);

ALTER TABLE araucano_fuente_registro DROP CONSTRAINT araucano_fuente_unica;
ALTER TABLE araucano_fuente_registro DROP COLUMN institucion;
ALTER TABLE araucano_fuente_registro
    ADD CONSTRAINT araucano_fuente_unica UNIQUE (periodo_anio, archivo, alumno_id, seq);

ALTER TABLE araucano_titulo DROP CONSTRAINT araucano_titulo_pk;
ALTER TABLE araucano_titulo DROP COLUMN institucion;
ALTER TABLE araucano_titulo ADD CONSTRAINT araucano_titulo_pkey PRIMARY KEY (codigo);

ALTER TABLE araucano_institucion DROP CONSTRAINT araucano_institucion_pk;
ALTER TABLE araucano_institucion DROP COLUMN institucion;
ALTER TABLE araucano_institucion ADD CONSTRAINT araucano_institucion_pkey PRIMARY KEY (codigo);

-- 5. Verificacion: conteo principal + resguardo = conteo previo, por tabla.
DO $verifica$
DECLARE
    r record;
    n bigint;
    res bigint;
BEGIN
    FOR r IN SELECT tabla, filas FROM siu_u1501_conteo LOOP
        EXECUTE format('SELECT count(*) FROM %I', r.tabla) INTO n;
        EXECUTE format('SELECT count(*) FROM %I', r.tabla || '_resguardo') INTO res;
        IF n + res <> r.filas THEN
            RAISE EXCEPTION 'U1501: se perdieron filas en %: antes % principal % resguardo %', r.tabla, r.filas, n, res;
        END IF;
    END LOOP;
END
$verifica$;

-- 6. Historial Flyway: quitar solo las filas de V601/V602.
DO $historial$
BEGIN
    IF to_regclass('public.flyway_schema_history') IS NOT NULL THEN
        DELETE FROM flyway_schema_history WHERE version IN ('601', '602');
    END IF;
END
$historial$;

DROP TABLE siu_u1501_conteo;
DROP TABLE siu_u1501_principal;
