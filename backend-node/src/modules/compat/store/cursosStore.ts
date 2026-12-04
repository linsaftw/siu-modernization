import type { TxClient } from '../../../platform/db/pool.js';

/**
 * Store de cursos Guarani compat (reemplaza AlmacenCursosGuarani en memoria).
 * Persistido en PostgreSQL por tenant; toda consulta filtra por tenant_id.
 * Escrituras dentro de transaccion usando el mismo client (ver withTransaction).
 */
export interface CursoCompat {
  readonly id: string;
  readonly version: number;
  readonly datos: Record<string, unknown>;
}

export interface CursosStore {
  listar(tx: TxClient, tenantId: string): Promise<readonly CursoCompat[]>;
  obtener(tx: TxClient, tenantId: string, id: string): Promise<CursoCompat | undefined>;
  /** Inserta; rechaza duplicado por PK (tenant_id, id) con error 23505 de PostgreSQL. */
  crear(tx: TxClient, tenantId: string, id: string, datos: Record<string, unknown>): Promise<CursoCompat>;
  /** Actualiza solo si version coincide (optimistic locking). Devuelve undefined si no coincide. */
  actualizar(
    tx: TxClient,
    tenantId: string,
    id: string,
    versionEsperada: number,
    datos: Record<string, unknown>,
  ): Promise<CursoCompat | undefined>;
  /** Borrado fisico acotado al tenant. Devuelve true si existia. */
  borrar(tx: TxClient, tenantId: string, id: string): Promise<boolean>;
}

interface FilaCurso {
  id: string;
  version: number;
  datos: Record<string, unknown>;
}

function aCurso(fila: FilaCurso): CursoCompat {
  return { id: fila.id, version: fila.version, datos: fila.datos };
}

export function crearCursosStore(): CursosStore {
  return {
    async listar(tx, tenantId) {
      const res = (await tx.query(
        'SELECT id, version, datos FROM compat_cursos WHERE tenant_id = $1 ORDER BY id',
        [tenantId],
      )) as { rows: FilaCurso[] };
      return res.rows.map(aCurso);
    },

    async obtener(tx, tenantId, id) {
      const res = (await tx.query(
        'SELECT id, version, datos FROM compat_cursos WHERE tenant_id = $1 AND id = $2',
        [tenantId, id],
      )) as { rows: FilaCurso[] };
      const fila = res.rows[0];
      return fila === undefined ? undefined : aCurso(fila);
    },

    async crear(tx, tenantId, id, datos) {
      const res = (await tx.query(
        'INSERT INTO compat_cursos (tenant_id, id, version, datos) VALUES ($1, $2, 1, $3::jsonb) RETURNING id, version, datos',
        [tenantId, id, JSON.stringify(datos)],
      )) as { rows: FilaCurso[] };
      const fila = res.rows[0];
      if (fila === undefined) throw new Error('INSERT compat_cursos sin fila devuelta');
      return aCurso(fila);
    },

    async actualizar(tx, tenantId, id, versionEsperada, datos) {
      const res = (await tx.query(
        `UPDATE compat_cursos SET datos = $4::jsonb, version = version + 1, updated_at = now()
          WHERE tenant_id = $1 AND id = $2 AND version = $3
          RETURNING id, version, datos`,
        [tenantId, id, versionEsperada, JSON.stringify(datos)],
      )) as { rows: FilaCurso[] };
      const fila = res.rows[0];
      return fila === undefined ? undefined : aCurso(fila);
    },

    async borrar(tx, tenantId, id) {
      const res = (await tx.query(
        'DELETE FROM compat_cursos WHERE tenant_id = $1 AND id = $2',
        [tenantId, id],
      )) as { rowCount?: number | null };
      return (res.rowCount ?? 0) > 0;
    },
  };
}
