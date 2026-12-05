/**
 * Paridad v2 de POST notificaciones-pagos y POST morosos (oraculo Java ControladorPropuestasGuarani).
 * Datos sinteticos; PostgreSQL real via prepararDbAislada (SIU_TEST_DB_ADMIN_URL).
 * Java: pago inexistente -> 404; exito -> 201 sin cuerpo; repetir la clave no duplica la fila.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const BASIC = `Basic ${Buffer.from('demo-usuario:demo-clave').toString('base64')}`;
const TENANT = 'demo';

describe('v2 notificaciones-pagos y morosos: persistencia idempotente y 404/400 como Java', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 4 });
    app = Fastify({ logger: false });
    await app.register(compatPlugin, {
      pool,
      credenciales: { usuario: 'demo-usuario', clave: 'demo-clave' },
      tenantId: TENANT,
    });
    await app.ready();
  });

  beforeEach(async () => {
    await pool.query('DELETE FROM compat_notificaciones WHERE tenant_id = $1', [TENANT]);
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
  });

  async function post(ruta: string, cuerpo: unknown) {
    return app.inject({
      method: 'POST',
      url: `/guarani/rest/v2/${ruta}`,
      headers: { authorization: BASIC, 'content-type': 'application/json' },
      payload: JSON.stringify(cuerpo),
    });
  }

  async function filas(tipo: 'pago' | 'moroso') {
    const r = await pool.query(
      'SELECT clave, datos FROM compat_notificaciones WHERE tenant_id = $1 AND tipo = $2 ORDER BY clave',
      [TENANT, tipo],
    );
    return r.rows as { clave: string; datos: Record<string, unknown> }[];
  }

  it('notificaciones-pagos: 201 sin cuerpo y fila persistida', async () => {
    const r = await post('notificaciones-pagos', { transaccion: 9001, estado: 'P', concepto: 'C' });
    expect(r.statusCode).toBe(201);
    expect(r.body).toBe('');
    expect(await filas('pago')).toEqual([{ clave: '9001', datos: { estado: 'P', concepto: 'C' } }]);
  });

  it('notificaciones-pagos: repetir la misma transaccion es idempotente (una fila, estado actualizado)', async () => {
    await post('notificaciones-pagos', { transaccion: 9002, estado: 'P', concepto: 'C' });
    const r = await post('notificaciones-pagos', { transaccion: 9002, estado: 'V', concepto: 'P' });
    expect(r.statusCode).toBe(201);
    expect(await filas('pago')).toEqual([{ clave: '9002', datos: { estado: 'V', concepto: 'P' } }]);
  });

  it('notificaciones-pagos: transaccion inexistente responde 404 Java y no persiste', async () => {
    const r = await post('notificaciones-pagos', { transaccion: 1, estado: 'P', concepto: 'C' });
    expect(r.statusCode).toBe(404);
    expect(r.json()).toMatchObject({ codigo: 'COMPAT_RECURSO_NO_EXISTE' });
    expect(await filas('pago')).toEqual([]);
  });

  it('notificaciones-pagos: validaciones 400 con mensajes Java y sin efecto', async () => {
    const r1 = await post('notificaciones-pagos', { estado: 'P', concepto: 'C' });
    expect(r1.statusCode).toBe(400);
    const r2 = await post('notificaciones-pagos', { transaccion: 9001, estado: 'X', concepto: 'C' });
    expect(r2.statusCode).toBe(400);
    const r3 = await post('notificaciones-pagos', { transaccion: 9001, estado: 'P', concepto: 'Z' });
    expect(r3.statusCode).toBe(400);
    expect(await filas('pago')).toEqual([]);
  });

  it('morosos: 201 sin cuerpo, una fila por transaccion, repetir no duplica', async () => {
    const cuerpo = { fecha: '2027-03-15', transacciones: [9001, 9003] };
    const r = await post('morosos', cuerpo);
    expect(r.statusCode).toBe(201);
    await post('morosos', cuerpo);
    expect((await filas('moroso')).map((f) => f.clave)).toEqual(['9001', '9003']);
    expect((await filas('moroso'))[0]?.datos).toEqual({ fecha: '2027-03-15' });
  });

  it('morosos: fecha inexistente o transacciones invalidas responden 400 sin efecto', async () => {
    const r1 = await post('morosos', { fecha: '2026-02-30', transacciones: [9001] });
    expect(r1.statusCode).toBe(400);
    expect(r1.json()).toMatchObject({ detail: 'La fecha debe tener formato AAAA-MM-DD.' });
    const r2 = await post('morosos', { fecha: '2027-03-15', transacciones: [] });
    expect(r2.statusCode).toBe(400);
    const r3 = await post('morosos', { fecha: '2027-03-15' });
    expect(r3.statusCode).toBe(400);
    expect(await filas('moroso')).toEqual([]);
  });
});
