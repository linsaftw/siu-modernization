-- Rollback manual de V1000 (Flyway community no ejecuta undo).
-- Ejecutar solo despues de U1001. Destruye datos sinteticos del sandbox de pagos.
DROP TABLE IF EXISTS pago_documento;
DROP TABLE IF EXISTS pago_asiento_linea;
DROP TABLE IF EXISTS pago_asiento;
DROP INDEX IF EXISTS ix_pago_evento_orden;
DROP TABLE IF EXISTS pago_evento_proveedor;
DROP TABLE IF EXISTS pago_orden;
