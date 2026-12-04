/**
 * Equivalentes Vitest de los metodos de PagosIntegracionTest (Java) que faltaban en el mapeo B.
 * PostgreSQL 17 real, base aislada por run con las migraciones V1000/V1001. Sin mocks de DB.
 * Requiere SIU_TEST_DB_ADMIN_URL: sin ella la suite falla con error claro.
 */
import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pagosPlugin from '../../src/modules/pagos/index.js';
import { ServicioPagos } from '../../src/modules/pagos/servicio.js';
import { firmarWebhook } from '../../src/modules/pagos/firma.js';
import type { PrincipalAcceso } from '../../src/platform/auth/principal.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const SECRETO = 'secreto-sandbox-sintetico-0001';
const ALUMNO: PrincipalAcceso = {
  id: 11, institucionId: 1, usuario: 'alumno-test-01', rol: 'ALUMNO', institucionCodigo: 'UNIV-DEMO-A',
};
const DEMO: PrincipalAcceso = {
  id: 21, institucionId: 1, usuario: 'alumno-demo-01', rol: 'ALUMNO', institucionCodigo: 'UNIV-DEMO-A',
};
const USUARIOS: Record<string, PrincipalAcceso> = { alumno: ALUMNO, demo: DEMO };

const CABECERA_SESION = 'x-test-sesion';
const CABECERA_CLAVE = 'idempotency-key';
const CONTEO_ASIENTOS = 'SELECT COUNT(*)::int AS total FROM pago_asiento a '
  + 'JOIN pago_orden o ON o.id = a.orden_id WHERE o.referencia = $1';

describe('pagos: equivalentes Java sobre PostgreSQL real', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 8 });
    app = Fastify({ logger: false });
    await app.register(pagosPlugin, {
      pool,
      resolvePrincipal: (request: FastifyRequest) => {
        const nombre = request.headers[CABECERA_SESION];
        return typeof nombre === 'string' ? USUARIOS[nombre] : undefined;
      },
      webhook: { secreto: SECRETO, toleranciaSegundos: 300 },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
  });

  function crearOrden(sesion: string, clave: string, cuerpo: Record<string, unknown>) {
    return app.inject({
      method: 'POST',
      url: '/api/demo/v1/pagos/ordenes',
      headers: { [CABECERA_SESION]: sesion, [CABECERA_CLAVE]: clave, 'content-type': 'application/json' },
      payload: JSON.stringify(cuerpo),
    });
  }

  function webhook(evento: Record<string, unknown>) {
    const cuerpo = Buffer.from(JSON.stringify(evento), 'utf8');
    const ts = Math.floor(Date.now() / 1000);
    return app.inject({
      method: 'POST',
      url: '/api/demo/v1/pagos/webhooks/sandbox',
      headers: { 'content-type': 'application/json', 'x-sandbox-timestamp': String(ts), 'x-sandbox-signature': firmarWebhook(SECRETO, ts, cuerpo) },
      payload: cuerpo,
    });
  }

  async function crearOrdenPendiente(monto: string, moneda: string): Promise<string> {
    const clave = `k-${randomUUID().slice(0, 12)}`;
    const creada = await crearOrden('alumno', clave, { institucion: 'UNIV-DEMO-A', concepto: 'Concepto sintetico', monto, moneda });
    expect(creada.statusCode).toBe(201);
    return creada.json<{ referencia: string }>().referencia;
  }

  async function contar(texto: string, valores: unknown[] = []): Promise<number> {
    const r = await pool.query(texto, valores);
    return Number(r.rows[0]?.total ?? -1);
  }

  it('crearOrdenRechazaMonedaNoPermitidaYMontoFueraDeRango', async () => {
    const base = { institucion: 'UNIV-DEMO-A', concepto: 'x', monto: '10.00', moneda: 'ARS' };
    const moneda = await crearOrden('alumno', `moneda-${randomUUID().slice(0, 8)}`, base);
    expect(moneda.statusCode).toBe(422);
    expect(moneda.json<{ codigo: string }>().codigo).toBe('MONEDA_NO_PERMITIDA');

    const alto = await crearOrden('alumno', `monto-${randomUUID().slice(0, 8)}`, { ...base, monto: '5000.01', moneda: 'USD' });
    expect(alto.statusCode).toBe(422);
    expect(alto.json<{ codigo: string }>().codigo).toBe('MONTO_FUERA_DE_RANGO');

    const cero = await crearOrden('alumno', `cero-${randomUUID().slice(0, 8)}`, { ...base, monto: '0.00', moneda: 'USD' });
    expect(cero.statusCode).toBe(400);
  });

  it('eventosConcurrentesDelMismoPagoAcreditanUnaSolaVez', async () => {
    const ref = await crearOrdenPendiente('77.00', 'USD');
    const eventId = `evt-race-${randomUUID().slice(0, 8)}`;
    const evento = { eventId, tipo: 'payment.succeeded', referencia: ref, monto: '77.00', moneda: 'USD' };
    const respuestas = await Promise.all(Array.from({ length: 8 }, () => webhook(evento)));
    const aplicados = respuestas.filter((r) => r.json<{ resultado: string }>().resultado === 'APLICADO');
    expect(aplicados).toHaveLength(1);
    expect(await contar('SELECT COUNT(*)::int AS total FROM pago_evento_proveedor WHERE event_id = $1', [eventId])).toBe(1);
    expect(await contar(CONTEO_ASIENTOS, [ref])).toBe(1);
  });

  it('pagoFallidoRechazaLaOrdenPendiente', async () => {
    const ref = await crearOrdenPendiente('30.00', 'USD');
    const fallido = await webhook({
      eventId: `evt-fail-${randomUUID().slice(0, 8)}`, tipo: 'payment.failed', referencia: ref, monto: '30.00', moneda: 'USD',
    });
    expect(fallido.statusCode).toBe(200);
    expect(fallido.json<{ resultado: string }>().resultado).toBe('APLICADO');
    const estado = await pool.query('SELECT estado FROM pago_orden WHERE referencia = $1', [ref]);
    expect(estado.rows[0]?.estado).toBe('RECHAZADA');
    expect(await contar(CONTEO_ASIENTOS, [ref])).toBe(0);
  });

  it('referenciaDesconocidaDevuelveNotFound', async () => {
    const desconocida = await webhook({
      eventId: `evt-ref-${randomUUID().slice(0, 8)}`, tipo: 'payment.succeeded',
      referencia: 'PAG-NOEXISTE0000000', monto: '10.00', moneda: 'USD',
    });
    expect(desconocida.statusCode).toBe(404);
    expect(desconocida.json<{ resultado: string }>().resultado).toBe('REFERENCIA_DESCONOCIDA');
  });

  it('documentoAlteradoEnBaseNoSeEntregaComoValido', async () => {
    const ref = await crearOrdenPendiente('60.00', 'USD');
    const pagado = await webhook({
      eventId: `evt-tamper-${randomUUID().slice(0, 8)}`, tipo: 'payment.succeeded', referencia: ref, monto: '60.00', moneda: 'USD',
    });
    expect(pagado.statusCode).toBe(200);
    const fila = await pool.query('SELECT id::text AS id FROM pago_orden WHERE referencia = $1', [ref]);
    const id = fila.rows[0]?.id as string;
    await pool.query('UPDATE pago_documento SET sha256 = $1 WHERE orden_id = $2', ['f'.repeat(64), id]);
    const documento = await app.inject({
      method: 'GET', url: `/api/demo/v1/pagos/ordenes/${id}/documento`, headers: { [CABECERA_SESION]: 'alumno' },
    });
    expect(documento.statusCode).toBe(500);
    expect(documento.json<{ codigo: string }>().codigo).toBe('DOCUMENTO_INTEGRIDAD');
  });

  it('sembradoDemoEsIdempotente', async () => {
    const servicio = new ServicioPagos(pool);
    await servicio.sembrarDemo();
    await servicio.sembrarDemo();
    expect(await contar("SELECT COUNT(*)::int AS total FROM pago_orden WHERE pagador_ref = 'alumno-demo-01'")).toBe(1);

    const orden = await app.inject({
      method: 'GET', url: '/api/demo/v1/pagos/ordenes/00000000-2027-4e01-8000-000000000001',
      headers: { [CABECERA_SESION]: 'demo' },
    });
    expect(orden.statusCode).toBe(200);
    const dto = orden.json<{ estado: string; referencia: string }>();
    expect(dto.estado).toBe('PENDIENTE');
    expect(dto.referencia).toBe('PAG-DEMO2027000001');
  });
});
