/**
 * Tipos de identidad del modulo acceso (port de Rol.java, PrincipalAcceso.java y AutoridadesAcceso.java).
 * Los roles se asignan solo desde el servidor; ningun endpoint de cliente los modifica.
 */

export const ROLES = ['ALUMNO', 'DOCENTE', 'ADMIN', 'ANALISTA'] as const;
export type Rol = (typeof ROLES)[number];

/** Identidad guardada en la sesion. El tenant (institucionId) sale siempre de la sesion. */
export interface PrincipalAcceso {
  readonly id: bigint;
  readonly institucionId: bigint;
  readonly usuario: string;
  readonly rol: Rol;
}

export const PREFIJO_ROL = 'ROLE_';
export const PREFIJO_INSTITUCION = 'INSTITUCION_';

/** Unico lugar que traduce la identidad de sesion a autoridades: ROLE_<ROL> e INSTITUCION_<id>. */
export function autoridadesDe(principal: PrincipalAcceso): readonly string[] {
  return [PREFIJO_ROL + principal.rol, PREFIJO_INSTITUCION + principal.institucionId.toString()];
}
