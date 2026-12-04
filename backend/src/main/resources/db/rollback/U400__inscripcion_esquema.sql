-- Rollback de V400__inscripcion_esquema.sql. Ejecutar despues de U401.
-- Destruye datos de inscripcion (solo fixtures sinteticos en demo).

DROP TABLE IF EXISTS inscripcion_auditoria;
DROP TABLE IF EXISTS inscripcion_recibo;
DROP TABLE IF EXISTS inscripcion_lista_espera;
DROP TABLE IF EXISTS inscripcion_idempotencia;
DROP TABLE IF EXISTS inscripcion_solicitud;
DROP TABLE IF EXISTS inscripcion_materia_aprobada;
DROP TABLE IF EXISTS inscripcion_requisito;
DROP TABLE IF EXISTS inscripcion_oferta;
