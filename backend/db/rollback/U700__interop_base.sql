-- Rollback de V700__interop_base.sql (modulo interop, W01).
-- Elimina solo tablas del modulo; no toca datos de otros modulos. Ejecutar con backup previo.
DROP TABLE IF EXISTS interop_linaje;
ALTER TABLE IF EXISTS interop_registro DROP CONSTRAINT IF EXISTS fk_interop_registro_entidad;
DROP TABLE IF EXISTS interop_entidad;
DROP TABLE IF EXISTS interop_registro;
DROP TABLE IF EXISTS interop_lote;
DROP TABLE IF EXISTS interop_fuente;
