-- C06 amplia el catalogo de operaciones auditadas: alta de fuentes, ediciones y revocacion de membresias.
-- Reemplaza solo el CHECK de operation de kn_audit (V1310). Datos sinteticos unicamente. Rango 1300-1399.
alter table kn_audit drop constraint kn_audit_operation_check;
alter table kn_audit add constraint kn_audit_operation_check
    check (operation in ('CONSULTA', 'APORTE_CREAR', 'APORTE_REVISAR', 'APORTE_RETRACTAR', 'BORRADO_SUJETO',
                         'FUENTE_REGISTRAR', 'EDICION_REGISTRAR', 'MEMBRESIA_REVOCAR'));
