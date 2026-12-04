import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const AUTH = { authorization: `Basic ${Buffer.from('demo-usuario:demo-clave').toString('base64')}` };

describe('compat Guarani: aislamiento de namespace y grupo convocatorias', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 8 });
    app = Fastify({ logger: false });
    await app.register(compatPlugin, {
      pool,
      credenciales: { usuario: 'demo-usuario', clave: 'demo-clave' },
      tenantId: 'demo',
    });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
  });

  it('laApiPropiaSigueSiendoLaMismaYNoRespondeComoCompat', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/demo/v1/acceso/csrf' });
    expect(r.statusCode).toBe(404);
    expect(r.json<{ error: string }>().error).toBe('Not Found');
  });

  for (const version of ['v1', 'v2'] as const) {
    it(`grupoConvocatoriasPreinscriptosInscripcionesEn${version.toUpperCase()}`, async () => {
      const base = `/guarani/rest/${version}`;
      const def = await app.inject({ method: 'GET', url: `${base}/convocatorias/1/definicion`, headers: AUTH });
      expect(def.statusCode).toBe(200);
      const asp = await app.inject({ method: 'GET', url: `${base}/convocatorias/1/aspirantes`, headers: AUTH });
      expect(asp.statusCode).toBe(200);
      expect(asp.json()).toHaveLength(2);
      const agenda = await app.inject({ method: 'GET', url: `${base}/preinscriptos/1/agenda`, headers: AUTH });
      expect(agenda.statusCode).toBe(200);
      expect(agenda.json()).toHaveLength(3);
      const agendaFiltrada = await app.inject({
        method: 'GET', url: `${base}/preinscriptos/1/agenda?fecha=2027-03-10`, headers: AUTH,
      });
      expect(agendaFiltrada.json()).toHaveLength(version === 'v1' ? 2 : 3);
      const inscripcion = await app.inject({ method: 'GET', url: `${base}/inscripciones/5001`, headers: AUTH });
      expect(inscripcion.statusCode).toBe(200);
      const inexistente = await app.inject({ method: 'GET', url: `${base}/inscripciones/9999`, headers: AUTH });
      expect(inexistente.statusCode).toBe(404);
    });
  }
});
