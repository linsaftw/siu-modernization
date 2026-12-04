/**
 * Repositorio pg del modulo planning (esquema V1200). Todas las consultas van parametrizadas
 * y filtran por tenant_id. Las escrituras versionadas usan optimistic locking (WHERE revision = $n).
 * Sin ORM. Las transacciones usan el mismo client (withTransaction).
 */
import type { ConnectablePool } from '../../platform/db/pool.js';
import { withTransaction } from '../../platform/db/pool.js';

export class ConflictoRevision extends Error {
  constructor(entidad: string) {
    super(`${entidad}: revision desactualizada`);
    this.name = 'ConflictoRevision';
  }
}

export interface FuenteFila {
  readonly id: string;
  readonly tenant_id: string;
  readonly code: string;
  readonly kind: 'CSV' | 'EXPORT' | 'API';
  readonly description: string;
  readonly last_loaded_at: Date | null;
  readonly stale_after_days: number;
  readonly version: number;
}

export interface DefinicionFila {
  readonly id: string;
  readonly tenant_id: string;
  readonly code: string;
  readonly version: number;
  readonly name: string;
  readonly description: string;
  readonly source_id: string;
  readonly lineage: string;
  readonly target_value: string | null;
  readonly target_unit: string | null;
  readonly due_date: string | null;
  readonly owner_role: string | null;
  readonly status: 'DRAFT' | 'ACTIVE' | 'RETIRED';
  readonly revision: number;
}

export interface NuevaFuente {
  readonly tenantId: string;
  readonly code: string;
  readonly kind: 'CSV' | 'EXPORT' | 'API';
  readonly description: string;
  readonly staleAfterDays: number;
}

export interface NuevaDefinicion {
  readonly tenantId: string;
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly sourceId: string;
  readonly lineage: string;
  readonly targetValue: string | null;
  readonly targetUnit: string | null;
  readonly dueDate: string | null;
  readonly ownerRole: string | null;
}

export async function crearFuente(pool: ConnectablePool, id: string, f: NuevaFuente): Promise<FuenteFila> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `insert into b_source (id, tenant_id, code, kind, description, stale_after_days)
       values ($1, $2, $3, $4, $5, $6)
       returning id, tenant_id, code, kind, description, last_loaded_at, stale_after_days, version`,
      [id, f.tenantId, f.code, f.kind, f.description, f.staleAfterDays],
    );
    return primera<FuenteFila>(r, 'fuente');
  });
}

export async function listarFuentes(pool: ConnectablePool, tenantId: string): Promise<FuenteFila[]> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `select id, tenant_id, code, kind, description, last_loaded_at, stale_after_days, version
         from b_source where tenant_id = $1 order by code`,
      [tenantId],
    );
    return filas<FuenteFila>(r);
  });
}

export async function crearDefinicion(pool: ConnectablePool, id: string, d: NuevaDefinicion): Promise<DefinicionFila> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `insert into b_definition
         (id, tenant_id, code, version, name, description, source_id, lineage,
          target_value, target_unit, due_date, owner_role)
       values ($1, $2, $3, 1, $4, $5, $6, $7, $8, $9, $10, $11)
       returning id, tenant_id, code, version, name, description, source_id, lineage,
                 target_value, target_unit, due_date::text as due_date, owner_role, status, revision`,
      [id, d.tenantId, d.code, d.name, d.description, d.sourceId, d.lineage,
        d.targetValue, d.targetUnit, d.dueDate, d.ownerRole],
    );
    return primera<DefinicionFila>(r, 'definicion');
  });
}

/**
 * Actualiza el estado de una definicion solo si la revision esperada coincide.
 * Devuelve la fila nueva o lanza ConflictoRevision (el handler responde 412).
 */
export async function cambiarEstadoDefinicion(
  pool: ConnectablePool,
  tenantId: string,
  id: string,
  revisionEsperada: number,
  estado: 'DRAFT' | 'ACTIVE' | 'RETIRED',
): Promise<DefinicionFila> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `update b_definition set status = $4, revision = revision + 1
        where tenant_id = $1 and id = $2 and revision = $3
       returning id, tenant_id, code, version, name, description, source_id, lineage,
                 target_value, target_unit, due_date::text as due_date, owner_role, status, revision`,
      [tenantId, id, revisionEsperada, estado],
    );
    const filasAfectadas = filas<DefinicionFila>(r);
    if (filasAfectadas.length === 0) throw new ConflictoRevision('definicion');
    return filasAfectadas[0] as DefinicionFila;
  });
}

/**
 * Registra una importacion. Idempotente por (tenant, idempotency_key): repetir la misma clave
 * devuelve la importacion existente sin insertar otra fila.
 */
export async function registrarImportacion(
  pool: ConnectablePool,
  id: string,
  imp: {
    tenantId: string;
    sourceId: string;
    inputHash: string;
    asOfDate: string;
    rowCount: number;
    duplicatesIdentical: number;
    status: 'ACCEPTED' | 'REJECTED';
    idempotencyKey: string;
  },
): Promise<{ id: string; inserted: boolean }> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `insert into b_import
         (id, tenant_id, source_id, input_hash, as_of_date, row_count,
          duplicates_identical, status, idempotency_key)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       on conflict (tenant_id, idempotency_key) do nothing
       returning id`,
      [id, imp.tenantId, imp.sourceId, imp.inputHash, imp.asOfDate, imp.rowCount,
        imp.duplicatesIdentical, imp.status, imp.idempotencyKey],
    );
    const insertadas = filas<{ id: string }>(r);
    if (insertadas.length > 0) return { id: insertadas[0]!.id, inserted: true };
    const previa = await tx.query(
      `select id from b_import where tenant_id = $1 and idempotency_key = $2`,
      [imp.tenantId, imp.idempotencyKey],
    );
    return { id: primera<{ id: string }>(previa, 'importacion').id, inserted: false };
  });
}

export async function crearInforme(
  pool: ConnectablePool,
  id: string,
  inf: { tenantId: string; code: string; title: string; authorId: string; metricId: string | null },
): Promise<{ id: string; revision: number; status: string }> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `insert into b_report (id, tenant_id, code, title, author_id, metric_id)
       values ($1, $2, $3, $4, $5, $6)
       returning id, revision, status`,
      [id, inf.tenantId, inf.code, inf.title, inf.authorId, inf.metricId],
    );
    return primera<{ id: string; revision: number; status: string }>(r, 'informe');
  });
}

/** Registra una decision de revision. El servicio valida author_id <> reviewer_id antes de llamar. */
export async function registrarRevision(
  pool: ConnectablePool,
  id: string,
  rev: { tenantId: string; reportId: string; reportRevision: number; reviewerId: string; decision: 'APPROVED' | 'REJECTED'; comment: string | null },
): Promise<void> {
  await withTransaction(pool, async (tx) => {
    await tx.query(
      `insert into b_review (id, tenant_id, report_id, report_revision, reviewer_id, decision, comment)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, rev.tenantId, rev.reportId, rev.reportRevision, rev.reviewerId, rev.decision, rev.comment],
    );
  });
}

/** Cambia el estado del informe con optimistic locking sobre revision. */
export async function cambiarEstadoInforme(
  pool: ConnectablePool,
  tenantId: string,
  id: string,
  revisionEsperada: number,
  estado: 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED',
  bodyHash: string | null,
): Promise<{ id: string; revision: number; status: string }> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `update b_report
          set status = $4, body_hash = coalesce($5, body_hash), revision = revision + 1, updated_at = now()
        where tenant_id = $1 and id = $2 and revision = $3
       returning id, revision, status`,
      [tenantId, id, revisionEsperada, estado, bodyHash],
    );
    const filasAfectadas = filas<{ id: string; revision: number; status: string }>(r);
    if (filasAfectadas.length === 0) throw new ConflictoRevision('informe');
    return filasAfectadas[0]!;
  });
}

export interface InformeFila {
  readonly id: string;
  readonly tenant_id: string;
  readonly code: string;
  readonly title: string;
  readonly author_id: string;
  readonly status: 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
  readonly revision: number;
}

export async function obtenerInforme(pool: ConnectablePool, tenantId: string, id: string): Promise<InformeFila | undefined> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `select id, tenant_id, code, title, author_id, status, revision
         from b_report where tenant_id = $1 and id = $2`,
      [tenantId, id],
    );
    return filas<InformeFila>(r)[0];
  });
}

/**
 * Aprueba un informe en IN_REVIEW y registra la revision en UNA transaccion: si el
 * optimistic lock (revision) falla, no queda ninguna fila de b_review. Lanza ConflictoRevision.
 */
export async function aprobarInformeTransaccion(
  pool: ConnectablePool,
  revisionId: string,
  a: { tenantId: string; informeId: string; revisionEsperada: number; reviewerId: string; comment: string | null },
): Promise<{ id: string; revision: number; status: string }> {
  return withTransaction(pool, async (tx) => {
    const u = await tx.query(
      `update b_report set status = 'APPROVED', revision = revision + 1, updated_at = now()
        where tenant_id = $1 and id = $2 and revision = $3 and status = 'IN_REVIEW'
       returning id, revision, status`,
      [a.tenantId, a.informeId, a.revisionEsperada],
    );
    const cambiados = filas<{ id: string; revision: number; status: string }>(u);
    if (cambiados.length === 0) throw new ConflictoRevision('informe');
    await tx.query(
      `insert into b_review (id, tenant_id, report_id, report_revision, reviewer_id, decision, comment)
       values ($1, $2, $3, $4, $5, 'APPROVED', $6)`,
      [revisionId, a.tenantId, a.informeId, a.revisionEsperada, a.reviewerId, a.comment],
    );
    return cambiados[0]!;
  });
}

export async function registrarMedicion(
  pool: ConnectablePool,
  id: string,
  m: {
    tenantId: string;
    processCode: string;
    actorRole: 'SOURCE_STEWARD' | 'AUTHOR' | 'REVIEWER' | 'VIEWER' | 'TENANT_ADMIN';
    mode: 'MANUAL' | 'ASSISTED';
    baselineMinutes: string;
    actualMinutes: string;
    reworkMinutes: string;
  },
): Promise<{ id: string; saved_minutes: string }> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `insert into b_measurement
         (id, tenant_id, process_code, actor_role, mode, baseline_minutes, actual_minutes, rework_minutes)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       returning id, saved_minutes::text as saved_minutes`,
      [id, m.tenantId, m.processCode, m.actorRole, m.mode, m.baselineMinutes, m.actualMinutes, m.reworkMinutes],
    );
    return primera<{ id: string; saved_minutes: string }>(r, 'medicion');
  });
}

interface ResultadoSql {
  readonly rows: readonly unknown[];
}

function filas<T>(r: unknown): T[] {
  return ((r as ResultadoSql).rows ?? []) as T[];
}

function primera<T>(r: unknown, entidad: string): T {
  const fila = filas<T>(r)[0];
  if (fila === undefined) throw new Error(`${entidad}: sin filas devueltas`);
  return fila;
}
