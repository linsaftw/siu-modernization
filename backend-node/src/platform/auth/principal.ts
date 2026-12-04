/**
 * Identidad autenticada de acceso (port de PrincipalAcceso.java y Rol.java).
 * El tenant (institucionId) sale siempre de la sesion del servidor, nunca de parametros del cliente.
 */

/** Roles de la demo. Se asignan solo desde el servidor. Mismos nombres que el enum Rol de Java. */
export const ROLES = ['ALUMNO', 'DOCENTE', 'ADMIN', 'ANALISTA'] as const;
export type Rol = (typeof ROLES)[number];

export interface PrincipalAcceso {
  /** acc_usuario.id */
  readonly id: number;
  /** acc_usuario.institucion_id: tenant de la sesion. */
  readonly institucionId: number;
  readonly usuario: string;
  readonly rol: Rol;
  /**
   * Extension Node: acc_institucion.codigo (p. ej. INST-SINT-A), cargado al login para que
   * IdentidadAlumnoSesion sea sincrono y no haga una consulta por peticion.
   */
  readonly institucionCodigo: string;
}
