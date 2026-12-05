-- Auditoria de inscripciones append-only (amenaza R-01): UPDATE, DELETE y TRUNCATE quedan bloqueados
-- para cualquier rol, incluido el de la aplicacion.
-- Rollback: db/rollback/U401__inscripcion_auditoria_inmutable.sql

CREATE FUNCTION inscripcion_auditoria_solo_insert() RETURNS trigger
    LANGUAGE plpgsql AS
$$
BEGIN
    RAISE EXCEPTION 'inscripcion_auditoria es append-only'
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER tr_inscripcion_auditoria_no_update_delete
    BEFORE UPDATE OR DELETE ON inscripcion_auditoria
    FOR EACH ROW EXECUTE FUNCTION inscripcion_auditoria_solo_insert();

CREATE TRIGGER tr_inscripcion_auditoria_no_truncate
    BEFORE TRUNCATE ON inscripcion_auditoria
    FOR EACH STATEMENT EXECUTE FUNCTION inscripcion_auditoria_solo_insert();
