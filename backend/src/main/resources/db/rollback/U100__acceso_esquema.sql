-- Rollback de V100__acceso_esquema.sql (G04 Acceso). Destruye datos sinteticos de acceso.
DROP TRIGGER IF EXISTS acc_auditoria_sin_truncate ON acc_auditoria;
DROP TRIGGER IF EXISTS acc_auditoria_inmutable ON acc_auditoria;
DROP FUNCTION IF EXISTS acc_auditoria_solo_insercion();
DROP TABLE IF EXISTS acc_auditoria;
DROP TABLE IF EXISTS acc_limite_tasa;
DROP TABLE IF EXISTS acc_buzon_simulado;
DROP TABLE IF EXISTS acc_token_recuperacion;
DROP TABLE IF EXISTS acc_usuario;
DROP TABLE IF EXISTS acc_institucion;
