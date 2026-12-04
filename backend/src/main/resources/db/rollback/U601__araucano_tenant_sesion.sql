-- Rollback de V601: vuelve al esquema de V600 (sin institucion). Las filas con tenant se borran.
DELETE FROM araucano_exportacion;
DELETE FROM araucano_fuente_registro;

ALTER TABLE araucano_exportacion DROP CONSTRAINT araucano_export_unica;
ALTER TABLE araucano_exportacion DROP COLUMN institucion;
ALTER TABLE araucano_exportacion
    ADD CONSTRAINT araucano_export_unica UNIQUE (periodo_anio, archivo, layout_version, codificacion);

ALTER TABLE araucano_fuente_registro DROP CONSTRAINT araucano_fuente_unica;
ALTER TABLE araucano_fuente_registro DROP COLUMN institucion;
ALTER TABLE araucano_fuente_registro
    ADD CONSTRAINT araucano_fuente_unica UNIQUE (periodo_anio, archivo, alumno_id, seq);
