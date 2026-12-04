-- Semilla sintetica de cursos Guarani compat (paridad con AlmacenCursosGuarani de Java).
-- Idempotente: ON CONFLICT DO NOTHING; no toca filas existentes del tenant.
INSERT INTO compat_cursos (tenant_id, id, version, datos) VALUES
  ('DEMO-UNIV', '1', 1, '{"plataforma":1,"id_curso_externo":1001,"comisiones":[{"comision":101},{"comision":102}]}'::jsonb),
  ('DEMO-UNIV', '2', 1, '{"plataforma":2,"id_curso_externo":2002,"comisiones":[{"comision":104}]}'::jsonb),
  ('DEMO-UNIV', '3', 1, '{"plataforma":1,"id_curso_externo":1003,"comisiones":[]}'::jsonb)
ON CONFLICT (tenant_id, id) DO NOTHING;
