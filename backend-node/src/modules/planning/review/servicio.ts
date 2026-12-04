/**
 * Revision de informes de planning. Regla B03: el autor nunca aprueba su propio informe.
 * `aprobarInforme` es la unica puerta de aprobacion: valida de forma sincrona (sin IO) y
 * devuelve la decision; la persistencia va despues, dentro de la misma transaccion del repo.
 */
import type { ConnectablePool } from '../../../platform/db/pool.js';
import { AppError } from '../../../platform/http/errors.js';
import { aprobarInformeTransaccion } from '../repositorio.js';

export interface SolicitudAprobacion {
  readonly informeId: string;
  readonly tenantId: string;
  readonly autorId: string;
  readonly revisorId: string;
}

export interface DecisionAprobacion {
  readonly informeId: string;
  readonly tenantId: string;
  readonly revisorId: string;
  readonly decision: 'APPROVED';
}

export function aprobarInforme(solicitud: SolicitudAprobacion): DecisionAprobacion {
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
export async function revisarYAprobar(
  pool: ConnectablePool,
  revisionId: string,
  solicitud: SolicitudAprobacion & { revisionEsperada: number; comment: string | null },
): Promise<{ id: string; revision: number; status: string }> {
  const decision = aprobarInforme(solicitud);
  return aprobarInformeTransaccion(pool, revisionId, {
    tenantId: decision.tenantId,
    informeId: decision.informeId,
    revisionEsperada: solicitud.revisionEsperada,
    reviewerId: decision.revisorId,
    comment: solicitud.comment,
  });
}
