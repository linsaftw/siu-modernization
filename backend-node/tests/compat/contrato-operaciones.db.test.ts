/**
 * Port de GuaraniContratoCompatIntegracionTest#todaLaOperacionDelSpecResponde200ParaImplementadasYSinoResponde501.
 * Recorre las 83 operaciones del inventario sobre el adaptador Fastify con PostgreSQL 17 real
 * (base aislada por run). Las implementadas no responden 501 ni 500; los GAP, 501; nunca 500.
 * Requiere SIU_TEST_DB_ADMIN_URL; sin base la prueba falla con error claro.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { OPERACIONES_GUARANI } from '../../src/modules/compat/operaciones.js';
import { RUTAS_GAP_501 } from '../../src/modules/compat/rutas.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const BASIC = `Basic ${Buffer.from('demo-usuario:demo-clave').toString('base64')}`;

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
});
