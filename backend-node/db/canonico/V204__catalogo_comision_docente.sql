-- G07 catalogo: vinculo docente-comision para la API /catalogo/docentes/me/comisiones.
-- docente_usuario es el usuario de acceso (acc_usuario.usuario) del docente titular; nulo si no tiene cuenta.
ALTER TABLE catalogo_comision ADD COLUMN docente_usuario VARCHAR(64);
CREATE INDEX ix_catalogo_comision_docente ON catalogo_comision (docente_usuario);
