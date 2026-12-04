-- Rollback manual de V1001 (Flyway community no ejecuta undo). Ejecutar antes de U1000.
ALTER TABLE pago_asiento_linea DROP CONSTRAINT IF EXISTS fk_pago_asiento_linea_cuenta;
DROP TABLE IF EXISTS pago_cuenta_contable;
