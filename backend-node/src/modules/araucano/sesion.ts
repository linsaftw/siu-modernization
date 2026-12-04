/**
 * Rol e institucion de la sesion de acceso (port de AraucanoSesion.java).
 * Roles: ADMIN (lectura y escritura) y ANALISTA (solo lectura). Convencion igual a notas: sin prefijo ROLE_.
 * La institucion efectiva es siempre la de la sesion: el valor viene de la autoridad INSTITUCION_<id>
 * y se resuelve a acc_institucion.codigo en el servicio. Un parametro distinto responde 403.
 */
import { AraucanoError, CODIGOS_ERROR } from './dominio.js';

export const ROL_ADMIN = 'ADMIN';
export const ROL_ANALISTA = 'ANALISTA';
export const ROLES_LECTURA: readonly string[] = [ROL_ADMIN, ROL_ANALISTA];
export const ROLES_ESCRITURA: readonly string[] = [ROL_ADMIN];

/** Datos crudos de la sesion tal como los entrega la plataforma. */
export interface SesionAraucano {
  readonly usuario: string;
  /** Id de acc_institucion de la sesion; undefined si no tiene tenant. */
  readonly institucion: string | undefined;
  readonly roles: readonly string[];
}

const LONG_MAX = 2n ** 63n - 1n;

export function exigirRol(sesion: SesionAraucano, permitidos: readonly string[]): void {
  if (!sesion.roles.some((rol) => permitidos.includes(rol))) {
    const mensaje = permitidos.includes(ROL_ANALISTA)
      ? 'Se requiere rol administrador o analista'
      : 'Se requiere rol administrador';
    throw new AraucanoError(403, CODIGOS_ERROR.SESION_ROL, mensaje,
      'Iniciar sesión con un usuario con el rol necesario.');
  }
}

export function sinInstitucion(): AraucanoError {
  return new AraucanoError(403, CODIGOS_ERROR.SESION_INSTITUCION,
    'La sesión no tiene institución asignada',
    'Iniciar sesión con un usuario asignado a una institución.');
}

/** Id de tenant validado (long positivo como texto). 403 si falta o no es un long valido. */
export function institucionIdDe(sesion: SesionAraucano): string {
  const valor = sesion.institucion;
  if (valor === undefined || !/^\d+$/.test(valor) || BigInt(valor) > LONG_MAX) {
    throw sinInstitucion();
  }
  return BigInt(valor).toString();
}
