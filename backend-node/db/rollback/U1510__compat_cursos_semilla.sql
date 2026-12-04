-- Revierte solo las filas sembradas si siguen sin modificar (version = 1): no borra datos creados o editados.
DELETE FROM compat_cursos
 WHERE tenant_id = 'DEMO-UNIV' AND id IN ('1','2','3') AND version = 1
   AND datos IN (
     '{"plataforma":1,"id_curso_externo":1001,"comisiones":[{"comision":101},{"comision":102}]}'::jsonb,
     '{"plataforma":2,"id_curso_externo":2002,"comisiones":[{"comision":104}]}'::jsonb,
     '{"plataforma":1,"id_curso_externo":1003,"comisiones":[]}'::jsonb);
