-- Datos sinteticos historicos sobre el esquema V601 (tenant institucion ya existe, V602 aun no aplicado).
-- Solo INSERTs: el esquema lo crean las migraciones canonicas (SIU_MIGRAR_HASTA=601).
INSERT INTO araucano_fuente_registro (institucion, periodo_anio, archivo, alumno_id, seq)
VALUES ('SINT01', 2027, 0, 'ALU-000001', 1), ('SINT01', 2027, 1, 'ALU-000002', 1);
INSERT INTO araucano_exportacion (institucion, periodo_anio, archivo, layout_version, codificacion)
VALUES ('SINT01', 2027, 0, 'PROVISIONAL-V0', 'UTF-8');
