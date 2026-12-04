/**
 * Equivalentes Node de AraucanoIntegrationTest#catalogoUpsertEsIdempotente y
 * #exportacionEsIdempotenteYArchivo0ExcluyeAlumnosSinOferta (PostgreSQL real, mismas aserciones que Java).
 */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import araucanoPlugin from '../../src/modules/araucano/index.js';
import type { SesionAraucano } from '../../src/modules/araucano/sesion.js';

if (!process.env['DATABASE_URL']) throw new Error('Falta DATABASE_URL: se requiere PostgreSQL 17 con migraciones.');
const BASE = '/api/demo/v1/araucano';

describe('araucano paridad Java (PostgreSQL real)', () => {
  let pool: pg.Pool;
  let app: FastifyInstance;
  let admin: SesionAraucano;
  let tenantId = '';

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: process.env['DATABASE_URL'], max: 4 });
    await pool.query(`INSERT INTO acc_institucion (codigo, nombre) VALUES ('ARAU-PAR', 'Institucion sintetica paridad')
                      ON CONFLICT (codigo) DO NOTHING`);
    const f = (await pool.query(`SELECT id FROM acc_institucion WHERE codigo = 'ARAU-PAR'`)).rows[0] as { id: string };
    tenantId = String(f.id);
    admin = { usuario: 'admin-paridad', institucion: tenantId, roles: ['ADMIN'] };
    app = Fastify();
    await app.register(araucanoPlugin, {
      pool, sinteticoHabilitado: true, layoutProvisionalPermitido: true,
      resolveSesion: (r) => {
        const h = r.headers['x-sesion-test'];
        return typeof h === 'string' ? (JSON.parse(h) as SesionAraucano) : undefined;
      },
    });
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const pedir = (metodo: 'GET' | 'PUT' | 'POST', url: string, cuerpo?: unknown) =>
    app.inject({
      method: metodo, url,
      headers: { 'x-sesion-test': JSON.stringify(admin), ...(cuerpo !== undefined ? { 'content-type': 'application/json' } : {}) },
      ...(cuerpo !== undefined ? { payload: JSON.stringify(cuerpo) } : {}),
    });

  it('catalogoUpsertEsIdempotente: dos PUT dejan una sola fila', async () => {
    const cuerpo = { nombre: 'Unidad de prueba', activa: true };
    const a = await pedir('PUT', `${BASE}/instituciones/UAT01`, cuerpo);
    expect(a.statusCode, a.body).toBe(200);
    expect((a.json() as { codigo: string }).codigo).toBe('UAT01');
    const b = await pedir('PUT', `${BASE}/instituciones/UAT01`, cuerpo);
    expect(b.statusCode, b.body).toBe(200);
    const n = await pool.query(
      `SELECT count(*)::int AS n FROM araucano_institucion WHERE institucion = $1 AND codigo = 'UAT01'`, ['ARAU-PAR']);
    expect((n.rows[0] as { n: number }).n).toBe(1);
  });

  it('exportacionEsIdempotenteYArchivo0ExcluyeAlumnosSinOferta', async () => {
    const anio = 2032;
    expect((await pedir('POST', `${BASE}/fuente-sintetica/${anio}`)).statusCode).toBe(200);
    const sol = { archivos: [0, 1, 2, 3, 13], codificacion: 'UTF-8' };
    const primera = await pedir('POST', `${BASE}/periodos/${anio}/exportaciones`, sol);
    const segunda = await pedir('POST', `${BASE}/periodos/${anio}/exportaciones`, sol);
    expect(primera.statusCode, primera.body).toBe(200);
    expect(segunda.body).toBe(primera.body);

    const ids = (primera.json() as { id: number; archivo: number }[]);
    const archivo0 = ids.find((e) => e.archivo === 0);
    const contenido = await pedir('GET', `${BASE}/exportaciones/${archivo0?.id ?? 0}/contenido`);
    expect(contenido.statusCode).toBe(200);
    const lineas = contenido.body.split(/\r?\n/).filter((l) => l.length > 0).length;
    const q = await pool.query(
      `SELECT count(DISTINCT alumno_id)::int AS n FROM araucano_fuente_registro
        WHERE institucion = $1 AND periodo_anio = $2 AND archivo = 1`, ['ARAU-PAR', anio]);
    expect(lineas).toBe((q.rows[0] as { n: number }).n);
  });
});
