/** Port de GuaraniPropuestasContratoIntegracionTest (seis metodos) y
 * GuaraniAlumnosContratoIntegracionTest (cambiosCalidades y noRegulares) sobre PostgreSQL real. */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const CREDENCIALES = { usuario: 'demo-usuario', clave: 'demo-clave' } as const;
const BASIC = `Basic ${Buffer.from(`${CREDENCIALES.usuario}:${CREDENCIALES.clave}`).toString('base64')}`;
const AUTH = { authorization: BASIC };
const RANGO = 'fecha_desde=2027-01-01&fecha_hasta=2027-12-31';

describe('contrato Guarani: propuestas y alumnos en PostgreSQL real', () => {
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

  it('listadoDePropuestasV1CumpleElContratoYOrdenaPorNombre', async () => {
    const r = await app.inject({ method: 'GET', url: '/guarani/rest/v1/propuestas-formativas', headers: AUTH });
    expect(r.statusCode).toBe(200);
    expect(r.json().length).toBeGreaterThanOrEqual(2);
    expect(r.json()[0]).toHaveProperty('propuesta');
    expect(r.json()[0].nombre).toBe('Curso sintetico de Redes'); // Java ordena por +propuesta_nombre
  });

  it('propuestaPorIdV1V2Y404', async () => {
    for (const version of ['v1', 'v2']) {
      const r = await app.inject({ method: 'GET', url: `/guarani/rest/${version}/propuestas-formativas/1001`, headers: AUTH });
      expect(r.statusCode).toBe(200);
      expect(JSON.parse(r.body)).toHaveProperty('propuesta');
    }
    const no = await app.inject({ method: 'GET', url: '/guarani/rest/v1/propuestas-formativas/999999', headers: AUTH });
    expect(no.statusCode).toBe(404);
    expect(no.json().codigo).toBe('COMPAT_RECURSO_NO_EXISTE');
  });

  it('filtroConCondicionDesconocidaResponde400ConCodigoPropio', async () => {
    const r = await app.inject({ method: 'GET', url: '/guarani/rest/v1/propuestas-formativas?propuesta_nombre=rareza;x', headers: AUTH });
    expect(r.statusCode).toBe(400);
    expect(r.json().codigo).toBe('COMPAT_SOLICITUD_INVALIDA');
  });

  it('filtroContieneReduceLaLista', async () => {
    const r = await app.inject({ method: 'GET', url: '/guarani/rest/v1/propuestas-formativas?propuesta_nombre=redes', headers: AUTH });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toHaveLength(1);
  });

  it('planesVersionesYSusActividades', async () => {
    const planes = await app.inject({ method: 'GET', url: '/guarani/rest/v2/planes-versiones', headers: AUTH });
    expect(planes.statusCode).toBe(200);
    expect(planes.json().length).toBeGreaterThanOrEqual(1);
    expect(planes.json()[0]).toHaveProperty('fecha_entrada_vigencia');
    const actividades = await app.inject({ method: 'GET', url: '/guarani/rest/v1/planes-versiones/2001/actividades', headers: AUTH });
    expect(actividades.statusCode).toBe(200);
    expect(actividades.json()[0]).toHaveProperty('codigo');
    const no = await app.inject({ method: 'GET', url: '/guarani/rest/v2/planes-versiones/999999/actividades', headers: AUTH });
    expect(no.statusCode).toBe(404);
  });

  it('notificacionDePagoEsIdempotenteY404SiNoExisteLaTransaccion', async () => {
    const payload = { transaccion: 9001, estado: 'V', concepto: 'C' };
    for (const _ of [1, 2]) {
      const r = await app.inject({ method: 'POST', url: '/guarani/rest/v1/notificaciones-pagos', headers: AUTH, payload });
      expect(r.statusCode).toBe(201);
    }
    const no = await app.inject({ method: 'POST', url: '/guarani/rest/v2/notificaciones-pagos', headers: AUTH, payload: { ...payload, transaccion: 1 } });
    expect(no.statusCode).toBe(404);
    const invalida = await app.inject({ method: 'POST', url: '/guarani/rest/v2/notificaciones-pagos', headers: AUTH, payload: { ...payload, estado: 'X' } });
    expect(invalida.statusCode).toBe(400);
  });

  it('morososV1YV2SinCsrfNiSesionYValidacion', async () => {
    const payload = { fecha: '2027-03-15', transacciones: [9002, 9003] };
    for (const version of ['v1', 'v2']) {
      const r = await app.inject({ method: 'POST', url: `/guarani/rest/${version}/morosos`, headers: AUTH, payload });
      expect(r.statusCode).toBe(version === 'v1' ? 201 : 501); // v2 sigue GAP explicito: sin fuente del proceso, no se simula un 2xx
    }
    const sinFecha = await app.inject({ method: 'POST', url: '/guarani/rest/v2/morosos', headers: AUTH, payload: { transacciones: [9002] } });
    expect(sinFecha.statusCode).toBe(400);
    const fechaInvalida = await app.inject({ method: 'POST', url: '/guarani/rest/v1/morosos', headers: AUTH, payload: { fecha: '15/03/2027', transacciones: [9002] } });
    expect(fechaInvalida.statusCode).toBe(400);
  });

  it('cambiosCalidadesCumpleElSpec', async () => {
    const r = await app.inject({ method: 'GET', url: `/guarani/rest/v2/alumnos-cambios-calidades?${RANGO}&motivo_calidad=2`, headers: AUTH });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toHaveLength(1);
    expect(r.json()[0].persona).toBe(2);
    expect(r.json()[0].historial).toHaveLength(1);
  });

  it('noRegularesCumpleElSpec', async () => {
    const r = await app.inject({ method: 'GET', url: `/guarani/rest/v2/alumnos-no-regulares?${RANGO}`, headers: AUTH });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toHaveLength(2);
  });

  it('pasivosCumpleElSpec', async () => {
    const r = await app.inject({ method: 'GET', url: `/guarani/rest/v2/alumnos-pasivos?${RANGO}`, headers: AUTH });
    expect(r.statusCode).toBe(200);
    expect(r.json().length).toBeGreaterThan(0);
  });

  it('sinCoincidenciasResponde200ConArregloVacio', async () => {
    for (const op of ['alumnos-cambios-calidades', 'alumnos-no-regulares', 'alumnos-pasivos']) {
      const r = await app.inject({ method: 'GET', url: `/guarani/rest/v2/${op}?${RANGO}&persona=999999`, headers: AUTH });
      expect(r.statusCode, op).toBe(200);
      expect(r.json(), op).toEqual([]);
    }
  });

  it('faltanFechasOInvalidasResponden400', async () => {
    const invalidas = ['', '?fecha_desde=2027-01-01', '?fecha_hasta=2027-12-31',
      '?fecha_desde=01-01-2027&fecha_hasta=2027-12-31',
      '?fecha_desde=2027-12-31&fecha_hasta=2027-01-01'];
    for (const op of ['alumnos-cambios-calidades', 'alumnos-no-regulares', 'alumnos-pasivos']) {
      for (const query of invalidas) {
        const r = await app.inject({ method: 'GET', url: `/guarani/rest/v2/${op}${query}`, headers: AUTH });
        expect(r.statusCode, `${op}${query}`).toBe(400);
        expect(r.json().codigo, `${op}${query}`).toBe('COMPAT_PARAMETROS_INVALIDOS');
      }
    }
  });

  it('parametrosTipadosInvalidosResponden400', async () => {
    const pasivo = await app.inject({ method: 'GET', url: `/guarani/rest/v2/alumnos-pasivos?${RANGO}&persona=abc`, headers: AUTH });
    expect(pasivo.statusCode).toBe(400);
    const noRegular = await app.inject({ method: 'GET', url: `/guarani/rest/v2/alumnos-no-regulares?${RANGO}&plan_cobrable=X`, headers: AUTH });
    expect(noRegular.statusCode).toBe(400);
  });

  it('rutaCercanaAOperacionDelSpecResponde404', async () => {
    const r = await app.inject({ method: 'GET', url: '/guarani/rest/v2/preinscriptos-cercanos-no-existe', headers: AUTH });
    expect(r.statusCode).toBe(404);
    expect(r.json().codigo).toBe('COMPAT_RUTA_NO_EXISTE');
  });

  it('cadaGetImplementadoRespondeLaFormaDelSpec', async () => {
    for (const [version, path] of [
      ['v1', '/preinscriptos'],
      ['v2', '/preinscriptos'],
    ]) {
      const r = await app.inject({ method: 'GET', url: `/guarani/rest/${version}${path}`, headers: AUTH });
      expect(r.statusCode, `${version}${path}`).toBe(200);
      expect(r.json()).toBeInstanceOf(Array);
      expect(r.json().length).toBeGreaterThan(0);
      expect(r.json()[0]).toHaveProperty('id_preinscripcion');
    }
  });

  it('laOperacionSinDatosDeFiltroNoDevuelveFormaErronea', async () => {
    const r = await app.inject({ method: 'GET', url: '/guarani/rest/v1/preinscriptos?usuario=no-existe', headers: AUTH });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual([]);
  });
});
