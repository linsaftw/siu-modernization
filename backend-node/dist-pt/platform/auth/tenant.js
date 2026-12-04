/**
 * Tenant de la sesion (port de la regla "institucionId sale de la sesion" de PrincipalAcceso.java).
 * Ningun parametro del cliente define el tenant.
 */
import { AppError } from '../http/errors.js';
export function tenantDe(principal) {
    return principal.institucionId;
}
/** Recurso de otra institucion se trata como inexistente: 404, igual que T-01 en Java. */
export function asegurarMismoTenant(principal, institucionIdRecurso) {
    if (institucionIdRecurso !== principal.institucionId) {
        throw new AppError(404, 'NO_ENCONTRADO', 'Recurso no encontrado');
    }
}
//# sourceMappingURL=tenant.js.map