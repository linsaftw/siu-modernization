/**
 * Pagos sobre PostgreSQL real (base aislada por run con las migraciones Java V1000/V1001).
 * Flujo orden -> webhook firmado -> documento -> conciliacion, replay idempotente y control de acceso.
 * Sin DB (sin SIU_TEST_DB_ADMIN_URL/DATABASE_URL) la suite se omite con motivo explicito.
 */
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import pg from 'pg';
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pagosPlugin from '../../src/modules/pagos/index.js';
import type { PrincipalAcceso } from '../../src/platform/auth/principal.js';
import { firmarWebhook } from '../../src/modules/pagos/firma.js';
import { hayDbAdmin, prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const SECRETO = 'secreto-sandbox-sintetico-0001';
const ALUMNO_1: PrincipalAcceso = { id: 11, institucionId: 1, usuario: 'alumno-demo-01', rol: 'ALUMNO', institucionCodigo: 'UNIV-DEMO-A' };
const ALUMNO_2: PrincipalAcceso = { id: 12, institucionId: 1, usuario: 'alumno-demo-02', rol: 'ALUMNO', institucionCodigo: 'UNIV-DEMO-A' };
const ADMIN: PrincipalAcceso = { id: 3, institucionId: 1, usuario: 'admin.a', rol: 'ADMIN', institucionCodigo: 'UNIV-DEMO-A' };
const USUARIOS: Record<string, PrincipalAcceso> = { alumno1: ALUMNO_1, alumno2: ALUMNO_2, admin: ADMIN };

const CABECERA_SESION = 'x-test-sesion';
const CABECERA_CLAVE = 'idempotency-key';

describe.skipIf(!hayDbAdmin())('pagos sobre PostgreSQL real', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    db = await prepararDbAislada();
    if (db === undefined) throw new Error('sin PostgreSQL de administracion');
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

  async function crearOrden(sesion: string, clave: string, cuerpo: Record<string, unknown>) {
    return app.inject({
      method: 'POST',
      url: '/api/demo/v1/pagos/ordenes',
      headers: { [CABECERA_SESION]: sesion, [CABECERA_CLAVE]: clave, 'content-type': 'application/json' },
      payload: JSON.stringify(cuerpo),
    });
  }

  function webhook(evento: Record<string, unknown>, opciones: { firma?: string; timestamp?: number } = {}) {
    const cuerpo = Buffer.from(JSON.stringify(evento), 'utf8');
    const ts = opciones.timestamp ?? Math.floor(Date.now() / 1000);
    const firma = opciones.firma ?? firmarWebhook(SECRETO, ts, cuerpo);
    return app.inject({
      method: 'POST',
      url: '/api/demo/v1/pagos/webhooks/sandbox',
      headers: { 'content-type': 'application/json', 'x-sandbox-timestamp': String(ts), 'x-sandbox-signature': firma },
      payload: cuerpo,
    });
  }

  it('flujo orden -> pago firmado -> documento -> conciliacion, con replay idempotente', async () => {
    const cuerpo = { institucion: 'UNIV-DEMO-A', concepto: 'Curso internacional (test)', monto: '120.50', moneda: 'EUR' };
    const creada = await crearOrden('alumno1', 'idem-flujo-0001', cuerpo);
    expect(creada.statusCode).toBe(201);
    const orden = creada.json<{ id: string; referencia: string; estado: string; monto: string; checkoutSandbox: string }>();
    expect(orden.estado).toBe('PENDIENTE');
    expect(orden.monto).toBe('120.50');
    expect(orden.referencia).toMatch(/^PAG-[0-9A-F]{20}$/);
    expect(orden.checkoutSandbox).toBe(`sandbox://pagos/checkout/${orden.referencia}`);

    const replay = await crearOrden('alumno1', 'idem-flujo-0001', cuerpo);
    expect(replay.statusCode).toBe(200);
    expect(replay.json<{ id: string }>().id).toBe(orden.id);

    const otroCuerpo = await crearOrden('alumno1', 'idem-flujo-0001', { ...cuerpo, monto: '99.00' });
    expect(otroCuerpo.statusCode).toBe(422);
    expect(otroCuerpo.json<{ codigo: string }>().codigo).toBe('IDEMPOTENCY_KEY_REUSED');

    const evento = { eventId: 'evt-test-flujo-0001', tipo: 'payment.succeeded', referencia: orden.referencia, monto: '120.50', moneda: 'EUR' };
    const aplicado = await webhook(evento);
    expect(aplicado.statusCode).toBe(200);
    expect(aplicado.json()).toEqual({ resultado: 'APLICADO', eventId: 'evt-test-flujo-0001' });

    const duplicado = await webhook(evento);
    expect(duplicado.statusCode).toBe(200);
    expect(duplicado.json<{ resultado: string }>().resultado).toBe('DUPLICADO');

    const acreditada = await app.inject({ method: 'GET', url: `/api/demo/v1/pagos/ordenes/${orden.id}`,
      headers: { [CABECERA_SESION]: 'alumno1' } });
    expect(acreditada.json<{ estado: string }>().estado).toBe('ACREDITADA');

    const doc = await app.inject({ method: 'GET', url: `/api/demo/v1/pagos/ordenes/${orden.id}/documento`,
      headers: { [CABECERA_SESION]: 'alumno1' } });
    expect(doc.statusCode).toBe(200);
    const documento = doc.json<{ tipo: string; texto: string; sha256: string; numero: string }>();
    expect(documento.tipo).toBe('CONFIRMACION');
    expect(documento.numero).toBe(`DOC-${orden.referencia}`);
    expect(documento.texto).toContain('monto=120.50\n');
    expect(documento.texto).toContain('estado=ACREDITADA\n');
    expect(createHash('sha256').update(documento.texto, 'utf8').digest('hex')).toBe(documento.sha256);

    const conc = await app.inject({ method: 'GET', url: '/api/demo/v1/pagos/conciliacion?desde=2000-01-01&hasta=2100-12-31',
      headers: { [CABECERA_SESION]: 'admin' } });
    expect(conc.statusCode).toBe(200);
    const r = conc.json<{ cuadra: boolean; porMoneda: { moneda: string; asientos: number; debe: number; haber: number }[];
      eventosPorResultado: Record<string, number>; asientosDesbalanceados: number; acreditadasSinAsiento: number }>();
    expect(r.cuadra).toBe(true);
    expect(r.asientosDesbalanceados).toBe(0);
    expect(r.acreditadasSinAsiento).toBe(0);
    const eur = r.porMoneda.find((t) => t.moneda === 'EUR');
    expect(eur?.debe).toBe(120.5);
    expect(eur?.haber).toBe(120.5);
    expect(r.eventosPorResultado['APLICADO']).toBeGreaterThanOrEqual(1);
  });

  it('webhook: firma invalida, timestamp fuera de ventana y monto distinto', async () => {
    const creada = await crearOrden('alumno2', 'idem-webhook-0002', { institucion: 'UNIV-DEMO-A', concepto: 'Test monto', monto: '45.00', moneda: 'USD' });
    const ref = creada.json<{ referencia: string }>().referencia;

    const firmaMala = await webhook({ eventId: 'evt-firma-mala-01', tipo: 'payment.succeeded', referencia: ref, monto: '45.00', moneda: 'USD' }, { firma: 'v1=' + '0'.repeat(64) });
    expect(firmaMala.statusCode).toBe(401);
    expect(firmaMala.json<{ codigo: string }>().codigo).toBe('FIRMA_INVALIDA');

    const viejo = await webhook({ eventId: 'evt-viejo-0000001', tipo: 'payment.succeeded', referencia: ref, monto: '45.00', moneda: 'USD' }, { timestamp: Math.floor(Date.now() / 1000) - 3600 });
    expect(viejo.statusCode).toBe(401);

    const monto = await webhook({ eventId: 'evt-monto-0000001', tipo: 'payment.succeeded', referencia: ref, monto: '46.00', moneda: 'USD' });
    expect(monto.statusCode).toBe(422);
    expect(monto.json<{ resultado: string }>().resultado).toBe('RECHAZADO_MONTO');

    const desconocida = await webhook({ eventId: 'evt-ref-0000001', tipo: 'payment.failed', referencia: 'PAG-NOEXISTE0000000001', monto: '45.00', moneda: 'USD' });
    expect(desconocida.statusCode).toBe(404);
    expect(desconocida.json<{ resultado: string }>().resultado).toBe('REFERENCIA_DESCONOCIDA');
  });

  it('control de acceso: orden ajena 404, conciliacion y sandbox solo admin, sin sesion 401', async () => {
    const creada = await crearOrden('alumno2', 'idem-acceso-0003', { institucion: 'UNIV-DEMO-A', concepto: 'Acceso', monto: '10.00', moneda: 'EUR' });
    const id = creada.json<{ id: string }>().id;

    const ajena = await app.inject({ method: 'GET', url: `/api/demo/v1/pagos/ordenes/${id}`, headers: { [CABECERA_SESION]: 'alumno1' } });
    expect(ajena.statusCode).toBe(404);
    expect(ajena.json<{ codigo: string }>().codigo).toBe('ORDEN_NO_ENCONTRADA');

    const conc = await app.inject({ method: 'GET', url: '/api/demo/v1/pagos/conciliacion?desde=2000-01-01&hasta=2100-12-31', headers: { [CABECERA_SESION]: 'alumno2' } });
    expect(conc.statusCode).toBe(403);

    const ops = await app.inject({ method: 'GET', url: '/api/demo/v1/pagos/sandbox/operaciones', headers: { [CABECERA_SESION]: 'alumno2' } });
    expect(ops.statusCode).toBe(403);

    const admin = await app.inject({ method: 'GET', url: '/api/demo/v1/pagos/sandbox/operaciones', headers: { [CABECERA_SESION]: 'admin' } });
    expect(admin.statusCode).toBe(200);
    expect(Array.isArray(admin.json<{ operaciones: unknown[] }>().operaciones)).toBe(true);

    const anonima = await app.inject({ method: 'GET', url: `/api/demo/v1/pagos/ordenes/${id}` });
    expect(anonima.statusCode).toBe(401);

    const sinClave = await app.inject({ method: 'POST', url: '/api/demo/v1/pagos/ordenes',
      headers: { [CABECERA_SESION]: 'alumno2', 'content-type': 'application/json' },
      payload: JSON.stringify({ institucion: 'UNIV-DEMO-A', concepto: 'x', monto: '1.00', moneda: 'EUR' }) });
    expect(sinClave.statusCode).toBe(400);
    expect(sinClave.json<{ codigo: string }>().codigo).toBe('CABECERA_REQUERIDA');

    const monedaMala = await crearOrden('alumno2', 'idem-moneda-0004', { institucion: 'UNIV-DEMO-A', concepto: 'x', monto: '1.00', moneda: 'ARS' });
    expect(monedaMala.json<{ codigo: string }>().codigo).toBe('MONEDA_NO_PERMITIDA');

    const cero = await crearOrden('alumno2', 'idem-cero-00005', { institucion: 'UNIV-DEMO-A', concepto: 'x', monto: '0.00', moneda: 'EUR' });
    expect(cero.statusCode).toBe(400);
  });
});
