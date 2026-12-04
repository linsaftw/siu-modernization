-- Alumnos sinteticos para G03 (solo datos de prueba, tenant INST-SINT-A = institucion 1).
-- Idempotente: ON CONFLICT DO NOTHING. La clave se copia del hash de alumno.a (semilla 2027),
-- asi cada alumno entra con la misma clave sintetica "Clave-Sintetica-2027!".
-- Requiere que alumno.a exista (lo crea la semilla de acceso). Cantidad: 100 (bench.alumno001..bench.alumno100).
INSERT INTO acc_usuario (institucion_id, usuario, correo, nombre_visible, rol, clave_hash, activo)
SELECT 1,
       'bench.alumno' || lpad(g::text, 3, '0'),
       'bench.alumno' || lpad(g::text, 3, '0') || '@sintetico.example',
       'Alumno sintetico bench ' || lpad(g::text, 3, '0'),
       'ALUMNO',
       (SELECT clave_hash FROM acc_usuario WHERE usuario = 'alumno.a'),
       true
FROM generate_series(1, 100) AS g
WHERE EXISTS (SELECT 1 FROM acc_usuario WHERE usuario = 'alumno.a')
ON CONFLICT (usuario) DO NOTHING;
