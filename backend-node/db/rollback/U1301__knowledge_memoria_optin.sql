-- Rollback de V1301: elimina la memoria privada opt-in (solo datos sinteticos).
DROP TABLE IF EXISTS kn_memoria_privada;
