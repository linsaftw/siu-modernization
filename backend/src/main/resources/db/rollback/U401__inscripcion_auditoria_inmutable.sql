-- Rollback de V401__inscripcion_auditoria_inmutable.sql.

DROP TRIGGER IF EXISTS tr_inscripcion_auditoria_no_truncate ON inscripcion_auditoria;
DROP TRIGGER IF EXISTS tr_inscripcion_auditoria_no_update_delete ON inscripcion_auditoria;
DROP FUNCTION IF EXISTS inscripcion_auditoria_solo_insert();
