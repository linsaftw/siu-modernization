-- Rollback de V402__inscripcion_carrera_recibo_numero.sql. Ejecutar antes de U400.
-- Destruye numeros de recibo y carreras de oferta (solo fixtures sinteticos en demo).

ALTER TABLE inscripcion_idempotencia DROP COLUMN IF EXISTS numero_recibo;
ALTER TABLE inscripcion_recibo DROP CONSTRAINT IF EXISTS ux_inscripcion_recibo_numero;
ALTER TABLE inscripcion_recibo DROP COLUMN IF EXISTS numero_recibo;
DROP TABLE IF EXISTS inscripcion_secuencia_recibo;
DROP INDEX IF EXISTS ix_inscripcion_oferta_carrera;
ALTER TABLE inscripcion_oferta DROP COLUMN IF EXISTS carrera_id;
DROP TABLE IF EXISTS inscripcion_carrera;
