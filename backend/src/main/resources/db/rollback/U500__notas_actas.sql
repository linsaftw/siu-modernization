-- Rollback de V500__notas_actas.sql (modulo notas, G06).
-- Destruye notas, actas e historial: ejecutar solo sobre fixtures o con backup verificado.

DROP TRIGGER IF EXISTS trg_notas_historial_sin_truncate ON notas_historial;
DROP TRIGGER IF EXISTS trg_notas_historial_inmutable ON notas_historial;
DROP FUNCTION IF EXISTS notas_historial_solo_insercion();
DROP TABLE IF EXISTS notas_historial;
DROP TABLE IF EXISTS notas_calificacion;
DROP TABLE IF EXISTS notas_acta;
DROP TABLE IF EXISTS notas_escala;
