import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accesoPlugin, BASE_ACCESO } from '../../src/modules/acceso/index.js';
import { LimitadorTasa } from '../../src/modules/acceso/limitador-tasa.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';
import { errorToResponse } from '../../src/platform/http/errors.js';

describe('AccesoLimiteTasaTest login por usuario (PostgreSQL real)', () => {
  let pool: pg.Pool;
  let app: ReturnType<typeof Fastify>;
  let db: DbAislada;
  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url });
    app = Fastify({ logger: false });
    app.setErrorHandler((error: unknown, request: FastifyRequest, reply: FastifyReply) => {
      const response = errorToResponse(error, { ruta: request.url.split('?')[0] ?? '' });
      for (const [name, value] of Object.entries(response.headers)) void reply.header(name, value);
      return reply.code(response.statusCode).send(response.body);
    });
    await app.register(accesoPlugin, {
      pool, limitador: new LimitadorTasa(pool), limitesLogin: { loginPorIp: 100, loginPorUsuario: 3, ventanaLoginSegundos: 900 },
      hasher: { coincide: async () => false, coincideFicticio: async () => {} } as never,
    });
    await app.ready();
  });
  afterAll(async () => { await app.close(); await pool.end(); await db.cerrar(); });
  it('loginPorUsuarioSeBloqueaConRetryAfterSinRevelarExistencia', async () => {
    const { rows: instituciones } = await pool.query<{ id: string }>(
      "INSERT INTO acc_institucion (codigo, nombre) VALUES ('TEST-LIMITE', 'Test sintetico') RETURNING id",
    );
    const existente = `existente.${crypto.randomUUID()}`;
    await pool.query(
      "INSERT INTO acc_usuario (institucion_id, usuario, correo, nombre_visible, rol, clave_hash) VALUES ($1, $2, 'test@demo.example', 'Test', 'ALUMNO', 'hash')",
      [instituciones[0]!.id, existente],
    );
    async function csrf() {
      const r = await app.inject({ method: 'GET', url: `${BASE_ACCESO}/csrf` });
      const cookie = String(r.headers['set-cookie']).split(';')[0]!;
      return { cookie, token: (r.json() as { token: string }).token };
    }
    const send = async (usuario: string) => {
      const c = await csrf();
      return app.inject({ method: 'POST', url: `${BASE_ACCESO}/sesiones`,
        headers: { cookie: c.cookie, 'x-csrf-token': c.token },
        payload: { usuario, clave: 'Clave-Incorrecta-2027' } });
    };
    const inexistente = `fantasma.${crypto.randomUUID()}`;
    for (let i = 0; i < 3; i++) {
      expect((await send(existente)).statusCode).toBe(401);
      expect((await send(inexistente)).statusCode).toBe(401);
    }
    const bloqueadoExistente = await send(existente);
    const bloqueadoInexistente = await send(inexistente);
    expect(bloqueadoExistente.statusCode).toBe(429);
    expect(bloqueadoInexistente.statusCode).toBe(429);
    expect(bloqueadoExistente.headers['retry-after']).toBeDefined();
    expect(bloqueadoExistente.body).toBe(bloqueadoInexistente.body);
  });
});
