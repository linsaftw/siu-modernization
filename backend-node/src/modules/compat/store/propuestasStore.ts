import type { TxClient } from '../../../platform/db/pool.js';

/**
 * Store de propuestas formativas Guarani compat (reemplaza AlmacenPropuestasGuarani en memoria).
 * Persistido en PostgreSQL por tenant. Lectura y siembra idempotente desde datos sinteticos.
 */
export interface PropuestaCompat {
  readonly id: string;
  readonly datos: Record<string, unknown>;
}

export interface PropuestasStore {
  listar(tx: TxClient, tenantId: string): Promise<readonly PropuestaCompat[]>;
  obtener(tx: TxClient, tenantId: string, id: string): Promise<PropuestaCompat | undefined>;
  /** Siembra idempotente: ON CONFLICT no pisa datos existentes. */
  sembrar(tx: TxClient, tenantId: string, id: string, datos: Record<string, unknown>): Promise<boolean>;
}

interface FilaPropuesta {
  id: string;
  datos: Record<string, unknown>;
}

export function crearPropuestasStore(): PropuestasStore {
  return {
    async listar(tx, tenantId) {
      const res = (await tx.query(
        'SELECT id, datos FROM compat_propuestas WHERE tenant_id = $1 ORDER BY id',
        [tenantId],
      )) as { rows: FilaPropuesta[] };
      return res.rows.map((f) => ({ id: f.id, datos: f.datos }));
    },

    async obtener(tx, tenantId, id) {
      const res = (await tx.query(
        'SELECT id, datos FROM compat_propuestas WHERE tenant_id = $1 AND id = $2',
        [tenantId, id],
      )) as { rows: FilaPropuesta[] };
      const fila = res.rows[0];
      return fila === undefined ? undefined : { id: fila.id, datos: fila.datos };
    },

    async sembrar(tx, tenantId, id, datos) {
      const res = (await tx.query(
        `INSERT INTO compat_propuestas (tenant_id, id, datos) VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (tenant_id, id) DO NOTHING`,
        [tenantId, id, JSON.stringify(datos)],
      )) as { rowCount?: number | null };
      return (res.rowCount ?? 0) > 0;
    },
  };
}
