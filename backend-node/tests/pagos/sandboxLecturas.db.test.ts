/**
 * Sandbox de pagos: lecturas filtradas por la institucion de la sesion.
 * Port de PagosSandboxLecturasIntegracionTest.java sobre PostgreSQL real (base aislada por run).
 * Las lecturas se filtran por la institucion de la sesion, nunca por parametros del request;
 * los recuentos y montos se comparan con SQL directo.
 */
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pagosPlugin from '../../src/modules/pagos/index.js';
import { sha256Hex } from '../../src/modules/pagos/documento.js';
import { PAGO_EXITOSO } from '../../src/modules/pagos/evento.js';
import { ServicioPagos } from '../../src/modules/pagos/servicio.js';
import type { PrincipalAcceso } from '../../src/platform/auth/principal.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const OPERACIONES = '/api/demo/v1/pagos/sandbox/operaciones';
const ASIENTOS = '/api/demo/v1/pagos/sandbox/asientos';
const CODIGO_A = 'UNIV-DEMO-A';
const CODIGO_B = 'UNIV-DEMO-B';
const REF_A = 'PAG-DEMO2027000001';
const EVENTO_A = 'evt-sandbox-lectura-01';
const CABECERA_SESION = 'x-test-sesion';

describe('sandbox de pagos: lecturas por institucion de la sesion', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let institucionA: number;
  let institucionB: number;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 8 });

    await pool.query(
      "INSERT INTO acc_institucion (codigo, nombre) VALUES ($1, 'Sintetica A'), ($2, 'Sintetica B') "
      + 'ON CONFLICT (codigo) DO NOTHING',
      [CODIGO_A, CODIGO_B],
    );
    const filaA = await pool.query<{ id: number }>('SELECT id FROM acc_institucion WHERE codigo = $1', [CODIGO_A]);
    const filaB = await pool.query<{ id: number }>('SELECT id FROM acc_institucion WHERE codigo = $1', [CODIGO_B]);
    institucionA = Number(filaA.rows[0]!.id);
    institucionB = Number(filaB.rows[0]!.id);

    const servicio = new ServicioPagos(pool);
    await servicio.sembrarDemo();
    // Acredita la orden demo de A: genera un asiento real (idempotente por event_id).
    const aplicado = await servicio.procesarWebhook(
      { eventId: EVENTO_A, tipo: PAGO_EXITOSO, referencia: REF_A, monto: '45.00', moneda: 'USD' },
      sha256Hex(EVENTO_A),
    );
    expect(aplicado).toBe('APLICADO');

    const usuarios: Record<string, PrincipalAcceso> = {
      adminA: { id: 3, institucionId: institucionA, usuario: 'admin.a', rol: 'ADMIN', institucionCodigo: CODIGO_A },
      adminB: { id: 4, institucionId: institucionB, usuario: 'admin.b', rol: 'ADMIN', institucionCodigo: CODIGO_B },
      analistaA: { id: 5, institucionId: institucionA, usuario: 'analista.a', rol: 'ANALISTA', institucionCodigo: CODIGO_A },
      analistaB: { id: 6, institucionId: institucionB, usuario: 'analista.b', rol: 'ANALISTA', institucionCodigo: CODIGO_B },
      alumnoA: { id: 11, institucionId: institucionA, usuario: 'alumno-demo-01', rol: 'ALUMNO', institucionCodigo: CODIGO_A },
    };
    app = Fastify({ logger: false });
    await app.register(pagosPlugin, {
      pool,
      resolvePrincipal: (request: FastifyRequest) => {
        const nombre = request.headers[CABECERA_SESION];
        return typeof nombre === 'string' ? usuarios[nombre] : undefined;
      },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
  });

  function get(url: string, sesion?: string) {
    return app.inject({
      method: 'GET',
      url,
      headers: sesion === undefined ? {} : { [CABECERA_SESION]: sesion },
    });
  }

  it('administradorVeSoloOperacionesDeSuInstitucion', async () => {
    const totalA = Number((await pool.query<{ total: bigint }>(
      'SELECT COUNT(*) AS total FROM pago_orden WHERE institucion_codigo = $1', [CODIGO_A],
    )).rows[0]!.total);
    const totalTodas = Number((await pool.query<{ total: bigint }>(
      'SELECT COUNT(*) AS total FROM pago_orden',
    )).rows[0]!.total);
    expect(totalA).toBeGreaterThan(0);
    expect(totalA).toBeLessThan(totalTodas);

    const respuesta = await get(OPERACIONES, 'adminA');
    expect(respuesta.statusCode).toBe(200);
    const cuerpo = respuesta.json<{ operaciones: { montoCentavos: number; estado: string }[] }>();
    expect(cuerpo.operaciones).toHaveLength(totalA);
    expect(typeof cuerpo.operaciones[0]!.montoCentavos).toBe('number');
    expect(cuerpo.operaciones[0]!.estado.length).toBeGreaterThan(0);
  });

  it('operacionesDeOtraInstitucionNoSeMezclan', async () => {
    const totalB = Number((await pool.query<{ total: bigint }>(
      'SELECT COUNT(*) AS total FROM pago_orden WHERE institucion_codigo = $1', [CODIGO_B],
    )).rows[0]!.total);
    const respuesta = await get(OPERACIONES, 'analistaB');
    expect(respuesta.statusCode).toBe(200);
    const cuerpo = respuesta.json<{ operaciones: { referencia: string }[] }>();
    expect(cuerpo.operaciones).toHaveLength(totalB);
    expect(cuerpo.operaciones.some((o) => o.referencia === REF_A)).toBe(false);
  });

  it('analistaVeAsientoRealDeSuInstitucionConMontoEnCentavos', async () => {
    const consulta = await pool.query<{ total: bigint; centavos: bigint }>(
      'SELECT COUNT(*) AS total, COALESCE(SUM(a.monto) * 100, 0)::bigint AS centavos '
      + 'FROM pago_asiento a JOIN pago_orden o ON o.id = a.orden_id '
      + 'WHERE o.institucion_codigo = $1',
      [CODIGO_A],
    );
    const asientosA = Number(consulta.rows[0]!.total);
    const centavosA = Number(consulta.rows[0]!.centavos);
    expect(asientosA).toBeGreaterThan(0);

    const respuesta = await get(ASIENTOS, 'analistaA');
    expect(respuesta.statusCode).toBe(200);
    const cuerpo = respuesta.json<{ asientos: { referencia: string; montoCentavos: number }[] }>();
    expect(cuerpo.asientos).toHaveLength(asientosA);
    expect(cuerpo.asientos[0]!.referencia).toBe(REF_A);
    expect(cuerpo.asientos[0]!.montoCentavos).toBe(4500);
    expect(cuerpo.asientos.reduce((suma, a) => suma + a.montoCentavos, 0)).toBe(centavosA);
  });

  it('institucionSinAsientosRecibeListaVacia', async () => {
    const respuesta = await get(ASIENTOS, 'adminB');
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json<{ asientos: unknown[] }>().asientos).toHaveLength(0);
  });

  it('sesionSinInstitucionNoLeeDatos', async () => {
    // En Node el tenant sale de la sesion: sin sesion resoluble no hay institucion y la lectura se
    // rechaza (equivalente a la ausencia de authority INSTITUCION_* de Java, que responde 4xx).
    const respuesta = await get(OPERACIONES);
    expect(respuesta.statusCode).toBeGreaterThanOrEqual(400);
    expect(respuesta.statusCode).toBeLessThan(500);
  });

  it('alumnoNoPuedeLeerElSandboxAdministrativo', async () => {
    expect((await get(OPERACIONES, 'alumnoA')).statusCode).toBe(403);
    expect((await get(ASIENTOS, 'alumnoA')).statusCode).toBe(403);
  });
});
