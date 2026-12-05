/**
 * C06 derecho de supresion: borra aportes, revisiones y membresias del miembro dentro del tenant,
 * sube el ACL epoch (invalida cache de recuperacion) y anonimiza su auditoria a 'ANON'.
 * Las citas (kn_claim_citation) apuntan a fuentes, no a aportes de miembros: no se derivan de este sujeto.
 * Los embeddings no existen en V1300/V1310: no hay nada que borrar en ese almacen.
 * Todo ocurre en una sola transaccion. Sin PII en el registro resultante.
 */
import { withTransaction, type TxClient } from '../../../platform/db/pool.js';
import type { KnowledgeDb, Fila } from '../repositorio.js';
import { VALOR_ANONIMO, hashSujeto } from '../auditoria/registro.js';

export interface ResultadoSupresion {
  readonly revisionesBorradas: number;
  readonly aportesBorrados: number;
  readonly membresiasBorradas: number;
  readonly auditoriasAnonimizadas: number;
  readonly epoch: number;
}

const filas = (r: unknown): Fila[] => (r as { rows?: Fila[] } | undefined)?.rows ?? [];
const cuenta = (r: unknown): number => (r as { rowCount?: number | null } | undefined)?.rowCount ?? 0;

const SQL_SET_ANONIMIZAR = "SELECT set_config('siu.anonimizar', $1, true)";

const SQL_ANONIMIZAR_ACTOR = [
  'UPDATE kn_audit SET actor_hash = $3 WHERE tenant_id = $1 AND actor_hash = $2 AND actor_hash <> $3',
].join(' ');

const SQL_ANONIMIZAR_SUJETO = [
  'UPDATE kn_audit SET subject_hash = $3 WHERE tenant_id = $1 AND subject_hash = $2 AND subject_hash <> $3',
].join(' ');

const SQL_BORRAR_REVISIONES = [
  'DELETE FROM kn_review r USING kn_contribution c',
  'WHERE r.contribution_id = c.id AND c.tenant_id = $1 AND (c.author_id = $2 OR r.reviewer_id = $2)',
].join(' ');

const SQL_BORRAR_APORTES = 'DELETE FROM kn_contribution WHERE tenant_id = $1 AND author_id = $2';

const SQL_BORRAR_MEMBRESIAS = 'DELETE FROM kn_membership WHERE tenant_id = $1 AND member_id = $2';

const SQL_INCREMENTAR_EPOCH = [
  'INSERT INTO kn_acl_epoch (tenant_id, epoch) VALUES ($1, 1)',
  'ON CONFLICT (tenant_id) DO UPDATE SET epoch = kn_acl_epoch.epoch + 1 RETURNING epoch',
].join(' ');

const SQL_REGISTRAR_BORRADO = [
  'INSERT INTO kn_audit (tenant_id, operation, scope, actor_hash, subject_hash, tokens, cost_micros, outcome)',
  "VALUES ($1, 'BORRADO_SUJETO', NULL, $2, $2, 0, 0, 'OK')",
].join(' ');

/** Ejecuta el borrado del miembro `memberId` en `tenantId`. Idempotente: una segunda llamada no encuentra nada que borrar. */
export async function suprimirSujeto(db: KnowledgeDb, tenantId: string, memberId: string): Promise<ResultadoSupresion> {
  const hash = hashSujeto(tenantId, memberId);
  return withTransaction(db, async (tx: TxClient) => {
    await tx.query(SQL_SET_ANONIMIZAR, ['on']);
    const auditoriasActor = cuenta(await tx.query(SQL_ANONIMIZAR_ACTOR, [tenantId, hash, VALOR_ANONIMO]));
    const auditoriasSujeto = cuenta(await tx.query(SQL_ANONIMIZAR_SUJETO, [tenantId, hash, VALOR_ANONIMO]));
    await tx.query(SQL_SET_ANONIMIZAR, ['off']);

    const revisionesBorradas = cuenta(await tx.query(SQL_BORRAR_REVISIONES, [tenantId, memberId]));
    const aportesBorrados = cuenta(await tx.query(SQL_BORRAR_APORTES, [tenantId, memberId]));
    const membresiasBorradas = cuenta(await tx.query(SQL_BORRAR_MEMBRESIAS, [tenantId, memberId]));
    const epoch = Number(filas(await tx.query(SQL_INCREMENTAR_EPOCH, [tenantId]))[0]?.['epoch'] ?? 0);
    await tx.query(SQL_REGISTRAR_BORRADO, [tenantId, VALOR_ANONIMO]);

    return {
      revisionesBorradas,
      aportesBorrados,
      membresiasBorradas,
      auditoriasAnonimizadas: auditoriasActor + auditoriasSujeto,
      epoch,
    };
  });
}
