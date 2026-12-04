import { AppError } from '../http/errors.js';
export function assertAuthenticated(principal) {
    if (principal === null || principal === undefined) {
        throw new AppError(401, 'NO_AUTENTICADO', 'Se requiere autenticacion');
    }
}
//# sourceMappingURL=index.js.map