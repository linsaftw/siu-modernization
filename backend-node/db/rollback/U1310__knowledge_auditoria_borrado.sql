-- Rollback de V1310: elimina la auditoria de conocimiento y su guardia (solo datos sinteticos).
drop trigger if exists tr_kn_audit_guardia on kn_audit;
drop table if exists kn_audit;
drop function if exists kn_audit_guardia();
