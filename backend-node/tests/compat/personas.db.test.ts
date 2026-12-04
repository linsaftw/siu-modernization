import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const CREDENCIALES = { usuario: 'demo-usuario', clave: 'demo-clave' } as const;
const AUTH = { authorization: `Basic ${Buffer.from(`${CREDENCIALES.usuario}:${CREDENCIALES.clave}`).toString('base64')}` };
type Spec = { definitions: Record<string, { properties: Record<string, unknown> }> };

describe('contrato Guarani: personas, docentes y alumnos sobre PostgreSQL real', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;
  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 8 });
    app = Fastify({ logger: false });
    await app.register(compatPlugin, { pool, credenciales: CREDENCIALES, tenantId: 'demo' });
    await app.ready();
  });
  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
  });

  for (const version of ['v1', 'v2']) {
    it(`grupoPersonasDocentesAlumnosEn${version.toUpperCase()}`, async () => {
      const specPath = fileURLToPath(new URL(`../../../docs/inventory/specs/guarani_${version}.json`, import.meta.url));
      const spec = JSON.parse(readFileSync(specPath, 'utf8')) as Spec;
      const base = `/guarani/rest/${version}`;
      const get = async (path: string) => app.inject({ method: 'GET', url: `${base}${path}`, headers: AUTH });
      const shape = (value: Record<string, unknown>, definition: string) =>
        expect(Object.keys(value).sort()).toEqual(Object.keys(spec.definitions[definition]!.properties).sort());
      const list = (value: Record<string, unknown>[], definition: string) => {
        expect(Array.isArray(value)).toBe(true);
        value.forEach((item) => shape(item, definition));
      };
      const problem = async (path: string, status: number) => {
        const r = await get(path);
        if (r.statusCode !== status) console.log('DBG', path, r.statusCode, r.body.slice(0, 300));
        expect(r.statusCode).toBe(status);
        expect(r.json()).toHaveProperty('codigo');
      };

      let r = await get('/personas');
      expect(r.statusCode).toBe(200); list(r.json(), 'Contacto'); expect(r.json()).toHaveLength(4);
      r = await get('/personas?tipo_documento=1&numero_documento=30111222');
      expect(r.statusCode).toBe(200); expect(r.json()).toHaveLength(1);
      await problem('/personas?tipo_documento=x', 400);
      r = await get('/personas/1/agenda');
      expect(r.statusCode).toBe(200); list(r.json(), 'Agenda'); expect(r.json()).toHaveLength(2);
      r = await get('/personas/1/agenda?fecha=2027-03-10'); expect(r.json()).toHaveLength(1);
      await problem('/personas/1/agenda?fecha=10-03-2027', 400);
      await problem('/personas/999/agenda', 404);
      r = await get('/personas/1/datosanalitico?codigo_titulo_araucano=TIT-SINT-001');
      expect(r.statusCode).toBe(200); list(r.json(), 'Historia'); expect(r.json()).toHaveLength(2);
      r = await get('/personas/1/datospersonales');
      expect(r.statusCode).toBe(200); list(r.json(), 'Persona');
      r = await get('/docentes'); expect(r.statusCode).toBe(200); list(r.json(), 'Docente'); expect(r.json()).toHaveLength(3);
      r = await get('/docentes?limit=2&page=2'); expect(r.json()).toHaveLength(1);
      await problem('/docentes?order=zzz', 400);
      r = await get('/docentes/101'); expect(r.statusCode).toBe(200); shape(r.json(), 'Docente');
      await problem('/docentes/999', 404);
      r = await get('/docentes/101/comisiones');
      expect(r.statusCode).toBe(200); list(r.json(), 'ResponsabilidadComision'); shape(r.json()[0].comision, 'Comision');
      r = await get('/docentes/101/mesas');
      expect(r.statusCode).toBe(200); list(r.json(), 'RolLlamadoMesa'); shape(r.json()[0].llamado_mesa, 'LlamadoMesa');
      r = await get('/alumnos?tipo_documento=1&numero_documento=30111222');
      expect(r.statusCode).toBe(200); shape(r.json(), 'Alumno');
      await problem('/alumnos?tipo_documento=1', 400);
      await problem('/alumnos?tipo_documento=1&numero_documento=31222333', 404);
    });
  }
});
