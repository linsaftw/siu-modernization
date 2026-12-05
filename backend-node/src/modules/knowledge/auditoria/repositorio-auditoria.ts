/** Persistencia de kn_audit (V1310). Solo INSERT y SELECT; la guardia de la base rechaza UPDATE/DELETE. */
import type { KnowledgeDb, Fila } from '../repositorio.js';
import type { AlmacenAuditoria, RegistroAuditoria } from './registro.js';

const SQL_REGISTRAR = [
  'INSERT INTO kn_audit (tenant_id, operation, scope, actor_hash, subject_hash, tokens, cost_micros, outcome)',
  'VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
].join(' ');

const SQL_LISTAR = [
  'SELECT id, occurred_at, operation, scope, actor_hash, subject_hash, tokens, cost_micros, outcome FROM kn_audit',
  'WHERE tenant_id = $1 ORDER BY id DESC LIMIT $2',
].join(' ');

export class RepositorioAuditoria implements AlmacenAuditoria {
  constructor(private readonly db: KnowledgeDb) {}

  async registrar(r: RegistroAuditoria): Promise<void> {
    await this.db.query(SQL_REGISTRAR, [
      r.tenantId,
      r.operation,
      r.scope ?? null,
      r.actorHash,
      r.subjectHash ?? null,
      r.tokens,
      r.costMicros,
      r.outcome,
    ]);
  }

  async listar(tenantId: string, limite: number): Promise<readonly Fila[]> {
    const { rows } = await this.db.query(SQL_LISTAR, [tenantId, Math.min(Math.max(1, limite), 500)]);
    return rows;
  }
}
