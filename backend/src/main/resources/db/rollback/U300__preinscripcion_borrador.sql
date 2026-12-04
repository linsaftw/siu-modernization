-- U300: reversa de V300__preinscripcion_borrador.sql (ejecución manual, no la corre Flyway).
-- Borra todos los borradores y preinscripciones del módulo; usar sólo sobre datos sintéticos.

DROP INDEX IF EXISTS ix_preinscripcion_titular;
DROP INDEX IF EXISTS ux_preinscripcion_enviada;
DROP INDEX IF EXISTS ux_preinscripcion_borrador_activo;
DROP TABLE IF EXISTS preinscripcion_borrador;
