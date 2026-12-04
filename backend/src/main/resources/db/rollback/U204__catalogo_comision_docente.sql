-- Rollback manual de V204 (Flyway community no revierte automaticamente).
DROP INDEX IF EXISTS ix_catalogo_comision_docente;
ALTER TABLE catalogo_comision DROP COLUMN IF EXISTS docente_usuario;
