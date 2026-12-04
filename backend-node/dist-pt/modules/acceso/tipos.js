/**
 * Tipos de identidad del modulo acceso (port de Rol.java, PrincipalAcceso.java y AutoridadesAcceso.java).
 * Los roles se asignan solo desde el servidor; ningun endpoint de cliente los modifica.
 */
export const ROLES = ['ALUMNO', 'DOCENTE', 'ADMIN', 'ANALISTA'];
export const PREFIJO_ROL = 'ROLE_';
export const PREFIJO_INSTITUCION = 'INSTITUCION_';
/** Unico lugar que traduce la identidad de sesion a autoridades: ROLE_<ROL> e INSTITUCION_<id>. */
export function autoridadesDe(principal) {
    return [PREFIJO_ROL + principal.rol, PREFIJO_INSTITUCION + principal.institucionId.toString()];
}
//# sourceMappingURL=tipos.js.map