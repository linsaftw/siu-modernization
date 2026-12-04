import pg from 'pg';
import type { AppConfig } from '../config/index.js';

/** Subconjunto minimo de un cliente de pg que usa el helper de transacciones. */
export interface TxClient {
  query(text: string, values?: readonly unknown[]): Promise<unknown>;
}

export interface ReleasableClient extends TxClient {
  release(destroy?: Error | boolean): void;
}

export interface ConnectablePool {
  connect(): Promise<ReleasableClient>;
}

export type IsolationLevel = 'READ COMMITTED' | 'REPEATABLE READ' | 'SERIALIZABLE';

export function createPool(db: AppConfig['database']): pg.Pool {
  return new pg.Pool({
    connectionString: db.url,
    max: db.poolMax,
    idleTimeoutMillis: db.idleTimeoutMs,
    connectionTimeoutMillis: db.connectionTimeoutMs,
    statement_timeout: db.statementTimeoutMs,
  });
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error('error no Error en transaccion');
}

/**
 * Ejecuta `fn` dentro de una transaccion usando SIEMPRE el mismo client.
 * - COMMIT si fn resuelve; ROLLBACK si fn o COMMIT fallan, y se relanza el error original.
 * - El client se libera en finally. Si el ROLLBACK falla, el client se libera con error
 *   (pg lo destruye en vez de devolverlo al pool con estado desconocido).
 */
export async function withTransaction<T>(
  pool: ConnectablePool,
  fn: (tx: TxClient) => Promise<T>,
  options: { isolation?: IsolationLevel } = {},
): Promise<T> {
  const client = await pool.connect();
  let releaseWith: Error | boolean | undefined;
  try {
    const begin = options.isolation
      ? `BEGIN ISOLATION LEVEL ${options.isolation}`
      : 'BEGIN';
    try {
      await client.query(begin);
    } catch (err) {
      releaseWith = toError(err);
      throw err;
    }

    try {
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackErr) {
        releaseWith = toError(rollbackErr);
      }
      throw err;
    }
  } finally {
    client.release(releaseWith);
  }
}
