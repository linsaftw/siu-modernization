import { describe, expect, it } from 'vitest';
import { withTransaction } from '../../src/platform/db/pool.js';
class FakeClient {
    failer;
    queries = [];
    releases = [];
    constructor(failer) {
        this.failer = failer;
    }
    async query(text) {
        this.queries.push(text);
        const err = this.failer?.(text);
        if (err !== undefined) {
            throw err;
        }
        return { rows: [] };
    }
    release(destroy) {
        this.releases.push(destroy);
    }
}
class FakePool {
    failer;
    connectError;
    clients = [];
    constructor(failer, connectError) {
        this.failer = failer;
        this.connectError = connectError;
    }
    async connect() {
        if (this.connectError !== undefined) {
            throw this.connectError;
        }
        const client = new FakeClient(this.failer);
        this.clients.push(client);
        return client;
    }
}
describe('withTransaction', () => {
    it('usa el mismo client para BEGIN, operaciones y COMMIT, y libera una vez sin error', async () => {
        const pool = new FakePool();
        const result = await withTransaction(pool, async (tx) => {
            await tx.query('INSERT INTO t(id) VALUES ($1)', [1]);
            await tx.query('UPDATE t SET id = 2');
            return 'ok';
        });
        expect(result).toBe('ok');
        expect(pool.clients).toHaveLength(1);
        const client = pool.clients[0];
        expect(client?.queries).toEqual(['BEGIN', 'INSERT INTO t(id) VALUES ($1)', 'UPDATE t SET id = 2', 'COMMIT']);
        expect(client?.releases).toEqual([undefined]);
    });
    it('hace ROLLBACK, relanza el error original y libera sin destruir el client', async () => {
        const pool = new FakePool();
        const original = new Error('violacion de cupo');
        await expect(withTransaction(pool, async (tx) => {
            await tx.query('UPDATE cupo SET n = n - 1');
            throw original;
        })).rejects.toBe(original);
        const client = pool.clients[0];
        expect(client?.queries).toEqual(['BEGIN', 'UPDATE cupo SET n = n - 1', 'ROLLBACK']);
        expect(client?.releases).toEqual([undefined]);
    });
    it('si COMMIT falla intenta ROLLBACK, relanza el error de COMMIT y libera el client', async () => {
        const commitError = new Error('serialization failure');
        const pool = new FakePool((text) => (text === 'COMMIT' ? commitError : undefined));
        await expect(withTransaction(pool, async () => 'hecho')).rejects.toBe(commitError);
        const client = pool.clients[0];
        expect(client?.queries).toEqual(['BEGIN', 'COMMIT', 'ROLLBACK']);
        expect(client?.releases).toEqual([undefined]);
    });
    it('si ROLLBACK falla, conserva el error original y libera el client con error (destruccion)', async () => {
        const original = new Error('fallo de negocio');
        const rollbackError = new Error('conexion caida');
        const pool = new FakePool((text) => (text === 'ROLLBACK' ? rollbackError : undefined));
        await expect(withTransaction(pool, async () => {
            throw original;
        })).rejects.toBe(original);
        const client = pool.clients[0];
        expect(client?.releases).toHaveLength(1);
        expect(client?.releases[0]).toBe(rollbackError);
    });
    it('libera el client aunque BEGIN falle, y propaga el error sin ejecutar fn', async () => {
        const beginError = new Error('BEGIN rechazado');
        const pool = new FakePool((text) => (text === 'BEGIN' ? beginError : undefined));
        let ran = false;
        await expect(withTransaction(pool, async () => {
            ran = true;
            return 'nunca';
        })).rejects.toBe(beginError);
        expect(ran).toBe(false);
        expect(pool.clients[0]?.releases).toEqual([beginError]);
    });
    it('aplica el nivel de aislamiento indicado sin interpolar texto libre', async () => {
        const pool = new FakePool();
        await withTransaction(pool, async () => undefined, { isolation: 'SERIALIZABLE' });
        expect(pool.clients[0]?.queries[0]).toBe('BEGIN ISOLATION LEVEL SERIALIZABLE');
    });
    it('propaga el fallo de pool.connect sin crear client', async () => {
        const pool = new FakePool(undefined, new Error('pool agotado'));
        await expect(withTransaction(pool, async () => 'nunca')).rejects.toThrow('pool agotado');
        expect(pool.clients).toHaveLength(0);
    });
});
//# sourceMappingURL=transaction.test.js.map