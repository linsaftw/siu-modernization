import { AppError } from '../http/errors.js';

/**
 * Minimo de autenticacion de la plataforma. Sesiones, CSRF, RBAC y tenant llegan
 * en el slot 08/09; aqui solo se fija el tipo y el guard para que las rutas
 * no dependan de una forma improvisada.
 */
export interface Principal {
  readonly subject: string;
  readonly tenantId: string;
  readonly roles: readonly string[];
}

export function assertAuthenticated(principal: Principal | null | undefined): asserts principal is Principal {
  if (principal === null || principal === undefined) {
    throw new AppError(401, 'NO_AUTENTICADO', 'Se requiere autenticacion');
  }
}
