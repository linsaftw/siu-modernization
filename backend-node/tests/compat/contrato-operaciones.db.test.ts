/**
 * Port de GuaraniContratoCompatIntegracionTest#todaLaOperacionDelSpecResponde200ParaImplementadasYSinoResponde501.
 * Recorre las 83 operaciones del inventario sobre el adaptador Fastify con PostgreSQL 17 real
 * (base aislada por run). Las implementadas no responden 501 ni 500; los GAP, 501; nunca 500.
 * Requiere SIU_TEST_DB_ADMIN_URL; sin base la prueba falla con error claro.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { OPERACIONES_GUARANI } from '../../src/modules/compat/operaciones.js';
import { RUTAS_GAP_501 } from '../../src/modules/compat/rutas.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const BASIC = `Basic ${Buffer.from('demo-usuario:demo-clave').toString('base64')}`;
const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Instancia los parametros {x} de la plantilla con un valor no vacio, como GuaraniPrueba.instanciar. */
function instanciar(ruta: string): string {
  return ruta.replace(/\{[^}]+\}/g, '1');
}

describe('todas las operaciones del spec sobre PostgreSQL real', () => {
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

  it('laTablaGeneradaCoincideConLosDosSpecs', async () => {
    const esperadas: string[] = [];
    for (const version of ['v1', 'v2'] as const) {
      const spec = JSON.parse(await readFile(path.join(RAIZ_REPO, 'docs', 'inventory', 'specs', `guarani_${version}.json`), 'utf8')) as {
        basePath: string;
        paths: Record<string, Record<string, unknown>>;
      };
      for (const [ruta, metodos] of Object.entries(spec.paths)) {
        for (const metodo of Object.keys(metodos)) {
          if (['get', 'post', 'put', 'delete'].includes(metodo)) esperadas.push(`${metodo.toUpperCase()} ${spec.basePath}${ruta}`);
        }
      }
    }
    expect(OPERACIONES_GUARANI.map(({ metodo, ruta }) => `${metodo} ${ruta}`).sort()).toEqual(esperadas.sort());
    expect(esperadas).toHaveLength(83);
  });

  it('todaLaOperacionDelSpecResponde200ParaImplementadasYSinoResponde501', async () => {
    let implementadas = 0;
    let gap = 0;
    for (const op of OPERACIONES_GUARANI) {
      const clave = `${op.metodo} ${op.ruta}`;
      const r = await app.inject({
        method: op.metodo,
        url: instanciar(op.ruta),
        headers: { authorization: BASIC },
      });
      const esGap = RUTAS_GAP_501.includes(op.ruta);
      if (esGap) {
        expect(r.statusCode, `GAP debe responder 501: ${clave} -> ${r.statusCode}`).toBe(501);
        gap++;
      } else {
        expect([501, 500], `implementada, no debe ser 501/500: ${clave}`).not.toContain(r.statusCode);
        implementadas++;
      }
      expect(r.statusCode, `nunca 500: ${clave}`).not.toBe(500);
    }
    expect(implementadas).toBe(83);
    expect(gap).toBe(0);
  });

  it('elAdaptadorNoExponeRutasFueraDelSpec', async () => {
    const r = await app.inject({
      method: 'GET',
      url: '/guarani/rest/v1/alumnos/x/y/z',
      headers: { authorization: BASIC },
    });
    expect(r.statusCode).toBe(404);
  });
});
