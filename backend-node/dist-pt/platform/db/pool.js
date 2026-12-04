import pg from 'pg';
export function createPool(db) {
    return new pg.Pool({
        connectionString: db.url,
        max: db.poolMax,
        idleTimeoutMillis: db.idleTimeoutMs,
        connectionTimeoutMillis: db.connectionTimeoutMs,
        statement_timeout: db.statementTimeoutMs,
    });
}
function toError(value) {
    return value instanceof Error ? value : new Error('error no Error en transaccion');
}
/**
 * Ejecuta `fn` dentro de una transaccion usando SIEMPRE el mismo client.
 * - COMMIT si fn resuelve; ROLLBACK si fn o COMMIT fallan, y se relanza el error original.
 * - El client se libera en finally. Si el ROLLBACK falla, el client se libera con error
 *   (pg lo destruye en vez de devolverlo al pool con estado desconocido).
 */
export async function withTransaction(pool, fn, options = {}) {
    const client = await pool.connect();
    let releaseWith;
    try {
        const begin = options.isolation
            ? `BEGIN ISOLATION LEVEL ${options.isolation}`
            : 'BEGIN';
        try {
            await client.query(begin);
        }
        catch (err) {
            releaseWith = toError(err);
            throw err;
        }
        try {
            const result = await fn(client);
            await client.query('COMMIT');
            return result;
        }
        catch (err) {
            try {
                await client.query('ROLLBACK');
            }
            catch (rollbackErr) {
                releaseWith = toError(rollbackErr);
            }
            throw err;
        }
    }
    finally {
        client.release(releaseWith);
    }
}
//# sourceMappingURL=pool.js.map