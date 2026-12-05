-- Rollback de V1311: vuelve al CHECK de operation de V1310. Falla si hay filas con las operaciones nuevas.
alter table kn_audit drop constraint kn_audit_operation_check;
alter table kn_audit add constraint kn_audit_operation_check
    check (operation in ('CONSULTA', 'APORTE_CREAR', 'APORTE_REVISAR', 'APORTE_RETRACTAR', 'BORRADO_SUJETO'));
