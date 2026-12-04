/**
 * Tenant de la sesion (port de la regla "institucionId sale de la sesion" de PrincipalAcceso.java).
 * Ningun parametro del cliente define el tenant.
 */
import { AppError } from '../http/errors.js';
import type { PrincipalAcceso } from './principal.js';

export function tenantDe(principal: PrincipalAcceso): number {
  return principal.institucionId;
}

/** Recurso de otra institucion se trata como inexistente: 404, igual que T-01 en Java. */
export function asegurarMismoTenant(principal: PrincipalAcceso, institucionIdRecurso: number): void {
  if (institucionIdRecurso !== principal.institucionId) {
    throw new AppError(404, 'NO_ENCONTRADO', 'Recurso no encontrado');
  }
}
