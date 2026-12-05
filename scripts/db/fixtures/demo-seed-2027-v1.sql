-- Seed demo v1 (semilla 2027, datos sinteticos deterministas). Se aplica DESPUES de migrar hasta V602+.
-- Version: demo-seed-2027-v1. Verificable con demo-seed-2027-v1.sql.sha256 (sha256sum -c).
-- Idempotente: ON CONFLICT DO NOTHING; reaplicar no duplica filas. No contiene datos reales.
-- Tenants: SINT01 (demo principal), SINT02 (aislamiento: no debe ver filas de SINT01).

INSERT INTO araucano_institucion (institucion, codigo, nombre, activa) VALUES
    ('SINT01', 'A01', 'Institucion sintetica 01', true),
    ('SINT02', 'A01', 'Institucion sintetica 02', true)
ON CONFLICT (institucion, codigo) DO NOTHING;

INSERT INTO araucano_titulo (institucion, codigo, nombre, activo) VALUES
    ('SINT01', 'T01', 'Tecnicatura sintetica en desarrollo de software', true),
    ('SINT01', 'T02', 'Licenciatura sintetica en gestion academica', true),
    ('SINT02', 'T01', 'Tecnicatura sintetica de aislamiento', true)
ON CONFLICT (institucion, codigo) DO NOTHING;

INSERT INTO araucano_fuente_registro
    (institucion, periodo_anio, archivo, alumno_id, seq, codigo_titulo, anio_ingreso, fecha_egreso,
     forma_ingreso, unidad_academica, dependencia_ingreso, dependencia_egreso, tipo, fecha,
     codigo_actividad, anio_cursada, dependencia_cursada, origen)
VALUES
    ('SINT01', 2027, 0, 'ALU-000001', 1, 'T01', 2025, NULL, 'INSC', 'UA01', 'D01', NULL, 'INGRESO', '2027-02-15', NULL, NULL, NULL, 'SINTETICO'),
    ('SINT01', 2027, 0, 'ALU-000002', 1, 'T01', 2026, NULL, 'INSC', 'UA01', 'D01', NULL, 'INGRESO', '2027-02-16', NULL, NULL, NULL, 'SINTETICO'),
    ('SINT01', 2027, 1, 'ALU-000003', 1, 'T02', 2024, NULL, 'PASE', 'UA01', 'D02', NULL, 'CURSADA', '2027-03-01', 'MAT01', 2027, 'D02', 'SINTETICO'),
    ('SINT01', 2027, 13, 'ALU-000004', 1, 'T02', 2023, '2027-11-30', 'INSC', 'UA01', 'D02', 'D02', 'EGRESO', '2027-11-30', NULL, NULL, NULL, 'SINTETICO'),
    ('SINT02', 2027, 0, 'ALU-000005', 1, 'T01', 2027, NULL, 'INSC', 'UA02', 'D03', NULL, 'INGRESO', '2027-02-20', NULL, NULL, NULL, 'SINTETICO')
ON CONFLICT (institucion, periodo_anio, archivo, alumno_id, seq) DO NOTHING;

INSERT INTO araucano_exportacion (institucion, periodo_anio, archivo, layout_version, codificacion)
VALUES
    ('SINT01', 2027, 0, 'PROVISIONAL-V0', 'UTF-8'),
    ('SINT01', 2027, 1, 'PROVISIONAL-V0', 'UTF-8'),
    ('SINT02', 2027, 0, 'PROVISIONAL-V0', 'UTF-8')
ON CONFLICT (institucion, periodo_anio, archivo, layout_version, codificacion) DO NOTHING;
