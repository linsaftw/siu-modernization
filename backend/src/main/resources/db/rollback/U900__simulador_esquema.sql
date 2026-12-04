-- Rollback de V900__simulador_esquema.sql (ejecutar manualmente; no lo aplica Flyway).
-- Solo borra tablas del simulador; no toca otros modulos.
DROP INDEX IF EXISTS ix_sim_corrida_escenario;
DROP INDEX IF EXISTS ix_sim_restriccion_escenario;
DROP INDEX IF EXISTS ix_sim_comision_escenario;
DROP INDEX IF EXISTS ix_sim_docente_escenario;
DROP TABLE IF EXISTS sim_corrida;
DROP TABLE IF EXISTS sim_restriccion;
DROP TABLE IF EXISTS sim_comision;
DROP TABLE IF EXISTS sim_docente;
DROP TABLE IF EXISTS sim_escenario;
