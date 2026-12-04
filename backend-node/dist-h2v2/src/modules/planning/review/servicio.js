import { AppError } from '../../../platform/http/errors.js';
import { aprobarInformeTransaccion } from '../repositorio.js';
export function aprobarInforme(solicitud) {
    if (solicitud.revisorId === solicitud.autorId) {
        throw new AppError(403, 'AUTOR_NO_REVISOR', 'El autor no puede aprobar su propio informe.');
    }
    return {
        informeId: solicitud.informeId,
        tenantId: solicitud.tenantId,
        revisorId: solicitud.revisorId,
        decision: 'APPROVED',
    };
}
/**
 * Valida la regla de revision y persiste la aprobacion (estado + b_review) en una transaccion.
 * `revisionEsperada` es el If-Match del cliente sobre el informe; si no coincide, ConflictoRevision.
 */
export async function revisarYAprobar(pool, revisionId, solicitud) {
    const decision = aprobarInforme(solicitud);
    return aprobarInformeTransaccion(pool, revisionId, {
        tenantId: decision.tenantId,
        informeId: decision.informeId,
        revisionEsperada: solicitud.revisionEsperada,
        reviewerId: decision.revisorId,
        comment: solicitud.comment,
    });
}
//# sourceMappingURL=servicio.js.map