/**
 * Flujo araucano contra PostgreSQL real. Requiere DATABASE_URL con las migraciones Flyway V600-V602 aplicadas
 * (backend/src/main/resources/db/migration) y al menos una fila en acc_institucion (el tenant de la sesion).
 * Sin DATABASE_URL o sin tenant las pruebas fallan con error claro; no se simula la base.
 * Usa el tenant existente: el aislamiento entre dos tenants queda sin verificar (ver test-map).
 */
import { createHash } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import araucanoPlugin from '../../src/modules/araucano/index.js';
import type { SesionAraucano } from '../../src/modules/araucano/sesion.js';

if (!process.env['DATABASE_URL']) {
  throw new Error('Falta DATABASE_URL: las pruebas de araucano requieren PostgreSQL 17 con migraciones V6xx.');
}
const BASE = '/api/demo/v1/araucano';
const ANIO = 2027;

describe('araucano flujo (PostgreSQL real)', () => {
  let pool: pg.Pool;
  let app: FastifyInstance;
  let admin: SesionAraucano;
  let analista: SesionAraucano;
  let codigoTenant = '';

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: process.env['DATABASE_URL'], max: 5 });
    // La base aislada del run nace sin instituciones: se siembra una sintetica (idempotente).
    await pool.query(
      `INSERT INTO acc_institucion (codigo, nombre) VALUES ('ARAU-TEST', 'Institucion sintetica araucano')
       ON CONFLICT (codigo) DO NOTHING`,
    );
    const fila = (await pool.query('SELECT id, codigo FROM acc_institucion ORDER BY id LIMIT 1')).rows[0] as
      { id: string; codigo: string } | undefined;
    if (fila === undefined) {
      throw new Error('no hay institucion sintetica para araucano');
    }
    codigoTenant = fila.codigo;
    admin = { usuario: 'admin-araucano', institucion: String(fila.id), roles: ['ADMIN'] };
    analista = { usuario: 'analista-araucano', institucion: String(fila.id), roles: ['ANALISTA'] };
    app = Fastify();
    await app.register(araucanoPlugin, {
      pool,
      sinteticoHabilitado: true,
      layoutProvisionalPermitido: true,
      resolveSesion: (request) => {
        const cabecera = request.headers['x-sesion-test'];
        return typeof cabecera === 'string' ? (JSON.parse(cabecera) as SesionAraucano) : undefined;
      },
    });
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
    await pool.end();
  });

  async function pedir(metodo: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, quien: SesionAraucano,
    cuerpo?: unknown): Promise<{ status: number; json: unknown; body: string }> {
    const r = await app.inject({
      method: metodo,
      url,
      headers: {
        'x-sesion-test': JSON.stringify(quien),
        ...(cuerpo !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(cuerpo !== undefined ? { payload: JSON.stringify(cuerpo) } : {}),
    });
    let json: unknown;
    try {
      json = JSON.parse(r.body) as unknown;
    } catch {
      json = undefined;
    }
    return { status: r.statusCode, json, body: r.body };
  }

  it('siembra idempotente, exporta, valida hash y borra solo lo sintetico', async () => {
    if (codigoTenant === '') {
      return;
    }
    await pedir('DELETE', `${BASE}/fuente-sintetica/${ANIO}?confirmar=BORRAR-SINTETICO-${ANIO}`, admin);

    const sembrado = await pedir('POST', `${BASE}/fuente-sintetica/${ANIO}`, admin);
    expect(sembrado.status).toBe(200);
    const primera = sembrado.json as { registrosInsertados: number; registrosExistentes: number };
    expect(primera.registrosInsertados).toBeGreaterThan(0);

    const repetido = await pedir('POST', `${BASE}/fuente-sintetica/${ANIO}`, admin);
    expect((repetido.json as { registrosInsertados: number }).registrosInsertados).toBe(0);

    const exportado = await pedir('POST', `${BASE}/periodos/${ANIO}/exportaciones`, admin,
      { archivos: [0, 1, 2, 3, 13], codificacion: 'UTF-8' });
    expect(exportado.status).toBe(200);
    const lista = exportado.json as { id: number; archivo: number; sha256: string; registros: number }[];
    expect(lista.map((e) => e.archivo)).toEqual([0, 1, 2, 3, 13]);

    const archivo0 = lista.find((e) => e.archivo === 0);
    expect(archivo0).toBeDefined();
    const contenido = await pedir('GET', `${BASE}/exportaciones/${archivo0?.id ?? 0}/contenido`, analista);
    expect(contenido.status).toBe(200);
    const hash = createHash('sha256').update(Buffer.from(contenido.body, 'utf8')).digest('hex');
    expect(hash).toBe(archivo0?.sha256);
    expect(contenido.body.split('\r\n').filter((l) => l.length > 0)).toHaveLength(archivo0?.registros ?? -1);

    const sinConfirmar = await pedir('DELETE', `${BASE}/fuente-sintetica/${ANIO}`, admin);
    expect(sinConfirmar.status).toBe(400);
    const borrado = await pedir('DELETE', `${BASE}/fuente-sintetica/${ANIO}?confirmar=BORRAR-SINTETICO-${ANIO}`, admin);
    expect(borrado.status).toBe(200);
    expect((borrado.json as { registrosBorrados: number }).registrosBorrados).toBeGreaterThan(0);
  });

  it('el analista lee la exportacion y no puede generarla', async () => {
    if (codigoTenant === '') {
      return;
    }
    const r = await pedir('POST', `${BASE}/periodos/${ANIO}/exportaciones`, analista, { archivos: [0] });
    expect(r.status).toBe(403);
    expect(r.json).toMatchObject({ codigo: 'ARAU-403-ROL' });
  });
});
