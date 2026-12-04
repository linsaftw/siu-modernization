/**
 * Autorizacion por rol (port de la regla hasRole/hasAnyRole de ConfiguracionAcceso.java).
 * Sin sesion vigente: 401. Con sesion pero rol insuficiente: 403.
 */
import { AppError } from '../http/errors.js';
export function requerirAutenticado(principal) {
    if (principal === undefined) {
        throw new AppError(401, 'NO_AUTENTICADO', 'Se requiere autenticacion');
    }
    return principal;
}
export function requerirRol(principal, roles) {
    const autenticado = requerirAutenticado(principal);
    if (!roles.includes(autenticado.rol)) {
        throw new AppError(403, 'PROHIBIDO', 'Operacion no permitida');
    }
    return autenticado;
}
//# sourceMappingURL=rbac.js.map