-- Siembra sintetica de filas araucano_* para probar V601/V602 preservando filas (ADR 0017).
-- Solo para bases de prueba (upgrade-restore-test.sh con SIU_QA_SEMBRAR_ARAUCANO=1). Datos 100% sinteticos.
-- Ejecutar sobre la base restaurada, ANTES de scripts/db/v601-v602-preservando.sql (esquema previo a V601).

INSERT INTO araucano_institucion (codigo, nombre) VALUES
    ('UNI01', 'Institucion sintetica 1'),
    ('UNI02', 'Institucion sintetica 2');

INSERT INTO araucano_titulo (codigo, nombre) VALUES
    ('TIT01', 'Titulo sintetico 1'),
    ('TIT02', 'Titulo sintetico 2');

INSERT INTO araucano_fuente_registro (periodo_anio, archivo, alumno_id, seq) VALUES
    (2027, 0, 'ALU-000001', 1),
    (2027, 1, 'ALU-000002', 1),
    (2027, 0, 'ALU-000001', 2);

INSERT INTO araucano_exportacion (periodo_anio, archivo, layout_version, codificacion) VALUES
    (2027, 0, 'SINT-V0', 'ASCII'),
    (2027, 1, 'SINT-V0', 'ASCII');
