-- Reparacion de V601 + V602 SIN BORRAR FILAS (ADR 0017, ruta de preservacion).
--
-- Reemplaza, solo en bases que YA tienen filas araucano_*, el DELETE de V601/V602.
-- Llega al mismo esquema final que V601/V602 (mismas columnas, orden, constraints y nombres),
-- pero las filas existentes pasan al tenant indicado en vez de borrarse.
-- Los archivos V601/V602 NO se editan: siguen siendo la fuente de verdad para bases limpias.
--
-- Precondicion: la sesion debe tener el tenant ya fijado:
--   psql "$SIU_DB_URL" -1 -X -v ON_ERROR_STOP=1 \
--     -c "SET siu.tenant = 'TENANT'" -f scripts/db/v601-v602-preservando.sql
-- El tenant se valida aqui (^[A-Za-z0-9-]{1,32}$). Sin BEGIN/COMMIT: la transaccion la da el llamador (-1 o JDBC).
-- Rollback: scripts/db/v601-v602-preservando-U.sql (requiere una sola institucion en las filas).
-- Datos sinteticos unicamente.

-- 0. Guardas: tenant valido y ninguna columna institucion todavia (si existe, es aplicacion parcial).
DO $guardas$
DECLARE
    t text := current_setting('siu.tenant', true);
BEGIN
    IF t IS NULL OR t !~ '^[A-Za-z0-9-]{1,32}$' THEN
        RAISE EXCEPTION 'siu.tenant ausente o invalido (%)', coalesce(t, '<nulo>');
    END IF;
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'institucion'
          AND table_name IN ('araucano_institucion', 'araucano_titulo',
                             'araucano_fuente_registro', 'araucano_exportacion')
    ) THEN
        RAISE EXCEPTION 'ya existe la columna institucion en una tabla araucano: aplicacion parcial, revision humana';
    END IF;
END
$guardas$;

-- 1. Conteos previos (temporal, se descarta al final).
CREATE TEMP TABLE siu_v601_conteo_previo AS
SELECT 'araucano_institucion'::text AS tabla, count(*) AS filas FROM araucano_institucion
UNION ALL SELECT 'araucano_titulo', count(*) FROM araucano_titulo
UNION ALL SELECT 'araucano_fuente_registro', count(*) FROM araucano_fuente_registro
UNION ALL SELECT 'araucano_exportacion', count(*) FROM araucano_exportacion;

-- 2. V601 preservando: tenant por backfill, sin DELETE.
ALTER TABLE araucano_fuente_registro ADD COLUMN institucion varchar(32);
UPDATE araucano_fuente_registro SET institucion = current_setting('siu.tenant');
ALTER TABLE araucano_fuente_registro ALTER COLUMN institucion SET NOT NULL;
ALTER TABLE araucano_fuente_registro
    ADD CONSTRAINT araucano_fuente_registro_institucion_check
    CHECK (institucion ~ '^[A-Za-z0-9-]{1,32}$');
ALTER TABLE araucano_fuente_registro DROP CONSTRAINT araucano_fuente_unica;
ALTER TABLE araucano_fuente_registro
    ADD CONSTRAINT araucano_fuente_unica UNIQUE (institucion, periodo_anio, archivo, alumno_id, seq);

ALTER TABLE araucano_exportacion ADD COLUMN institucion varchar(32);
UPDATE araucano_exportacion SET institucion = current_setting('siu.tenant');
ALTER TABLE araucano_exportacion ALTER COLUMN institucion SET NOT NULL;
ALTER TABLE araucano_exportacion
    ADD CONSTRAINT araucano_exportacion_institucion_check
    CHECK (institucion ~ '^[A-Za-z0-9-]{1,32}$');
ALTER TABLE araucano_exportacion DROP CONSTRAINT araucano_export_unica;
ALTER TABLE araucano_exportacion
    ADD CONSTRAINT araucano_export_unica UNIQUE (institucion, periodo_anio, archivo, layout_version, codificacion);

-- 3. V602 preservando: catalogos por tenant, sin DELETE.
ALTER TABLE araucano_institucion ADD COLUMN institucion varchar(32);
UPDATE araucano_institucion SET institucion = current_setting('siu.tenant');
ALTER TABLE araucano_institucion ALTER COLUMN institucion SET NOT NULL;
ALTER TABLE araucano_institucion
    ADD CONSTRAINT araucano_institucion_institucion_check
    CHECK (institucion ~ '^[A-Za-z0-9-]{1,32}$');
ALTER TABLE araucano_institucion DROP CONSTRAINT araucano_institucion_pkey;
ALTER TABLE araucano_institucion ADD CONSTRAINT araucano_institucion_pk PRIMARY KEY (institucion, codigo);

ALTER TABLE araucano_titulo ADD COLUMN institucion varchar(32);
UPDATE araucano_titulo SET institucion = current_setting('siu.tenant');
ALTER TABLE araucano_titulo ALTER COLUMN institucion SET NOT NULL;
ALTER TABLE araucano_titulo
    ADD CONSTRAINT araucano_titulo_institucion_check
    CHECK (institucion ~ '^[A-Za-z0-9-]{1,32}$');
ALTER TABLE araucano_titulo DROP CONSTRAINT araucano_titulo_pkey;
ALTER TABLE araucano_titulo ADD CONSTRAINT araucano_titulo_pk PRIMARY KEY (institucion, codigo);

-- 4. Verificacion: conteos iguales y todas las filas en el tenant indicado.
DO $verifica$
DECLARE
    r record;
    n bigint;
    t text := current_setting('siu.tenant');
BEGIN
    FOR r IN SELECT tabla, filas FROM siu_v601_conteo_previo LOOP
        EXECUTE format('SELECT count(*) FROM %I', r.tabla) INTO n;
        IF n <> r.filas THEN
            RAISE EXCEPTION 'conteo distinto en %: antes % despues %', r.tabla, r.filas, n;
        END IF;
        EXECUTE format('SELECT count(*) FROM %I WHERE institucion IS DISTINCT FROM %L', r.tabla, t) INTO n;
        IF n <> 0 THEN
            RAISE EXCEPTION 'filas de % fuera del tenant %: %', r.tabla, t, n;
        END IF;
    END LOOP;
END
$verifica$;

DROP TABLE siu_v601_conteo_previo;
