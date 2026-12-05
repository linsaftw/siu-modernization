/**
 * Snapshots de cohorte (esquema V1220): entrada validada por fecha de corte, con hash y filas.
 * SQL parametrizado, filtra siempre por tenant_id. Las escrituras van en transaccion con un solo client.
 */
import type { ConnectablePool } from '../../platform/db/pool.js';
import { withTransaction } from '../../platform/db/pool.js';
import type { FilaCohorte } from './calculo/retencion.js';

export interface FuenteCohorte {
  readonly id: string;
  readonly code: string;
  readonly last_loaded_at: Date | null;
  readonly stale_after_days: number;
}

export interface SnapshotResumen {
  readonly id: string;
  readonly source_id: string;
  readonly as_of_date: string;
  readonly loaded_at: Date;
  readonly row_count: number;
  readonly input_hash: string;
}

export interface SnapshotCompleto extends SnapshotResumen {
  readonly payload: FilaCohorte[];
}

export interface NuevoSnapshot {
  readonly tenantId: string;
  readonly sourceId: string;
  readonly asOf: string;
  readonly filas: readonly FilaCohorte[];
  readonly hash: string;
}

function filasDe<T>(r: unknown): T[] {
  return ((r as { rows?: T[] }).rows ?? []) as T[];
}

/** Fuente del tenant o undefined. El tenant sale de la sesion, nunca del cliente. */
export async function fuenteCohorte(pool: ConnectablePool, tenantId: string, sourceId: string): Promise<FuenteCohorte | undefined> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      'select id, code, last_loaded_at, stale_after_days from b_source where tenant_id = $1 and id = $2',
      [tenantId, sourceId],
    );
    return filasDe<FuenteCohorte>(r)[0];
  });
}

/** Inserta el snapshot y actualiza last_loaded_at de la fuente en la misma transaccion. */
export async function guardarSnapshot(pool: ConnectablePool, id: string, s: NuevoSnapshot): Promise<SnapshotResumen | undefined> {
  return withTransaction(pool, async (tx) => {
    const fuente = await tx.query(
      'update b_source set last_loaded_at = now(), version = version + 1 where tenant_id = $1 and id = $2 returning id',
      [s.tenantId, s.sourceId],
    );
    if (filasDe(fuente).length === 0) return undefined;
    const r = await tx.query(
      `insert into b_cohort_snapshot (id, tenant_id, source_id, as_of_date, row_count, input_hash, payload)
       values ($1, $2, $3, $4::date, $5, $6, $7::jsonb)
       returning id, source_id, as_of_date::text as as_of_date, loaded_at, row_count, input_hash`,
      [id, s.tenantId, s.sourceId, s.asOf, s.filas.length, s.hash, JSON.stringify(s.filas)],
    );
    return filasDe<SnapshotResumen>(r)[0];
  });
}

/** Historia de snapshots de una fuente, opcionalmente acotada por fechas de corte (inclusive). */
export async function historiaSnapshots(
  pool: ConnectablePool,
  tenantId: string,
  sourceId: string,
  desde: string | null,
  hasta: string | null,
): Promise<SnapshotResumen[]> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `select id, source_id, as_of_date::text as as_of_date, loaded_at, row_count, input_hash
         from b_cohort_snapshot
        where tenant_id = $1 and source_id = $2
          and ($3::date is null or as_of_date >= $3::date)
          and ($4::date is null or as_of_date <= $4::date)
        order by as_of_date desc, loaded_at desc`,
      [tenantId, sourceId, desde, hasta],
    );
    return filasDe<SnapshotResumen>(r);
  });
}

/** Snapshot vigente al corte: el mas reciente con as_of_date <= asOf. */
export async function snapshotAsOf(pool: ConnectablePool, tenantId: string, sourceId: string, asOf: string): Promise<SnapshotCompleto | undefined> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `select id, source_id, as_of_date::text as as_of_date, loaded_at, row_count, input_hash, payload
         from b_cohort_snapshot
        where tenant_id = $1 and source_id = $2 and as_of_date <= $3::date
        order by as_of_date desc, loaded_at desc
        limit 1`,
      [tenantId, sourceId, asOf],
    );
    return filasDe<SnapshotCompleto>(r)[0];
  });
}

/** Snapshot por id dentro del tenant (con payload). */
export async function obtenerSnapshot(pool: ConnectablePool, tenantId: string, id: string): Promise<SnapshotCompleto | undefined> {
  return withTransaction(pool, async (tx) => {
    const r = await tx.query(
      `select id, source_id, as_of_date::text as as_of_date, loaded_at, row_count, input_hash, payload
         from b_cohort_snapshot where tenant_id = $1 and id = $2`,
      [tenantId, id],
    );
    return filasDe<SnapshotCompleto>(r)[0];
  });
}
