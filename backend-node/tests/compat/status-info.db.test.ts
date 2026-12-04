/**
 * status e info del namespace compat Guarani (ADR 0014) contra PostgreSQL real.
 * Equivalente a GuaraniStatusInfoCompatIntegracionTest: forma del spec, sin cookies/sesion,
 * operaciones publicas en v1/v2 y prefijo de otra version no implementado.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

interface PropiedadSpec {
  readonly type?: string;
}
interface DefinicionSpec {
  readonly properties?: Readonly<Record<string, PropiedadSpec>>;
}
interface SpecGuarani {
  readonly definitions?: Readonly<Record<string, DefinicionSpec>>;
}

async function spec(version: 'v1' | 'v2'): Promise<SpecGuarani> {
  const ruta = path.join(RAIZ_REPO, 'docs', 'inventory', 'specs', `guarani_${version}.json`);
  return JSON.parse(await readFile(ruta, 'utf8')) as SpecGuarani;
}

describe('compat Guarani: status e info (PostgreSQL real)', () => {
  let base: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    base = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: base.url, max: 4 });
    app = Fastify();
    await app.register(compatPlugin, {
      pool,
      credenciales: { usuario: 'demo-usuario', clave: 'demo-clave-sintetica' },
      tenantId: 'tenant-sintetico',
    });
    await app.ready();
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
    if (base !== undefined) await base.cerrar();
  });

  it('statusResponde200EnAmbasVersionesSinCookies', async () => {
    for (const version of ['v1', 'v2'] as const) {
      const r = await app.inject({ method: 'GET', url: `/guarani/rest/${version}/status` });
      expect(r.statusCode, version).toBe(200);
      expect(r.headers['set-cookie'], version).toBeUndefined();
    }
  });

  it('infoRespondeConLaFormaDeDefinitionsInfoDelSpec', async () => {
    for (const version of ['v1', 'v2'] as const) {
      const r = await app.inject({ method: 'GET', url: `/guarani/rest/${version}/info` });
      expect(r.statusCode, version).toBe(200);
      expect(r.headers['set-cookie'], version).toBeUndefined();
      const cuerpo = r.json() as Record<string, unknown>;
      expect(typeof cuerpo).toBe('object');
      const declaradas = (await spec(version)).definitions?.['info']?.properties ?? {};
      expect(Object.keys(cuerpo).sort(), version).toEqual(Object.keys(declaradas).sort());
      for (const [campo, definicion] of Object.entries(declaradas)) {
        expect(definicion.type, `${version}: ${campo}`).toBe('string');
        expect(typeof cuerpo[campo], `${version}: ${campo}`).toBe('string');
      }
      expect(cuerpo['api_major'], version).toBe(version.slice(1));
    }
  });

  it('statusEInfoNoRequierenSesionNiCsrf', async () => {
    for (const url of ['/guarani/rest/v2/status', '/guarani/rest/v2/info']) {
      const r = await app.inject({ method: 'GET', url });
      expect(r.statusCode, url).toBe(200);
    }
  });

  it('elPrefijoDeOtraVersionNoSeTrataComoImplementado', async () => {
    const r = await app.inject({ method: 'GET', url: '/guarani/rest/v3/info' });
    expect(r.statusCode).toBe(404);
  });
});
