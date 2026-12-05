-- V601 (rango araucano 600-699): aislamiento por institucion de la sesion (acc_institucion.codigo).
-- Las filas existentes son solo sinteticas (origen SINTETICO) y no tienen tenant: se borran antes de agregar la columna.
-- Las exportaciones se regeneran desde la fuente, asi que tambien se borran.
-- Rollback: backend/src/main/resources/db/rollback/U601__araucano_tenant_sesion.sql

DELETE FROM araucano_exportacion;
DELETE FROM araucano_fuente_registro WHERE origen = 'SINTETICO';

ALTER TABLE araucano_fuente_registro
    ADD COLUMN institucion varchar(32) NOT NULL CHECK (institucion ~ '^[A-Za-z0-9-]{1,32}$');
ALTER TABLE araucano_fuente_registro DROP CONSTRAINT araucano_fuente_unica;
ALTER TABLE araucano_fuente_registro
    ADD CONSTRAINT araucano_fuente_unica UNIQUE (institucion, periodo_anio, archivo, alumno_id, seq);

ALTER TABLE araucano_exportacion
    ADD COLUMN institucion varchar(32) NOT NULL CHECK (institucion ~ '^[A-Za-z0-9-]{1,32}$');
ALTER TABLE araucano_exportacion DROP CONSTRAINT araucano_export_unica;
ALTER TABLE araucano_exportacion
    ADD CONSTRAINT araucano_export_unica UNIQUE (institucion, periodo_anio, archivo, layout_version, codificacion);
