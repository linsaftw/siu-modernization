import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyRequest } from 'fastify';
import { readFile } from 'node:fs/promises';
import inscripcionPlugin, { BASE_INSCRIPCION } from '../../src/modules/inscripcion/index.js';
import { createPool } from '../../src/platform/db/pool.js';
import { alumno, crearOferta, nuevaInstitucion } from './db.js';
import type pg from 'pg';

const URL_DB = process.env['DATABASE_URL'] ?? process.env['SIU_TEST_DB_ADMIN_URL'];

describe('inscripcion contrato (PostgreSQL real)', () => {
  let pool: pg.Pool;
  let app: ReturnType<typeof Fastify>;
  beforeAll(async () => {
    if (URL_DB === undefined) throw new Error('DATABASE_URL o SIU_TEST_DB_ADMIN_URL requerido');
    pool = createPool({ url: URL_DB, poolMax: 5, idleTimeoutMs: 1_000, connectionTimeoutMs: 5_000, statementTimeoutMs: 15_000 });
    app = Fastify({ logger: false });
    await app.register(inscripcionPlugin, { pool, resolveIdentidad: (r: FastifyRequest) => {
      const id = r.headers['x-alumno'];
      return typeof id === 'string' ? alumno(id, id) : undefined;
    } });
  });
  afterAll(async () => { await app.close(); await pool.end(); });
  it('contratoDeclaraCaminosYCamposDeInscripcion', async () => {
    const doc = await readFile(new URL('../../../contracts/demo-v1.yaml', import.meta.url), 'utf8');
    expect(doc).toContain('  /inscripcion/ofertas:');
    expect(doc).toContain('  /inscripcion/solicitudes:');
    expect(doc).toContain('  /inscripcion/solicitudes/{id}/recibos:');
    for (const expected of ['InscripcionRequest:', 'ofertaId:', 'carreraId:', 'Idempotency-Key', "'201':", "'202':", "'400':", "'404':", "'409':", "'422':"]) {
      expect(doc).toContain(expected);
    }
  });
  it('inscripcionConfirmadaRespondeLoQueDeclaraElContrato', async () => {
    await crearOferta(pool, 'SYN-CTR1', 'OF-CTR1', 5, 0);
    const res = await app.inject({ method: 'POST', url: `${BASE_INSCRIPCION}/solicitudes`, headers: { 'x-alumno': 'SYN-CTR1', 'idempotency-key': 'ctr-1' }, payload: { ofertaId: 'OF-CTR1', carreraId: 'TDS' } });
    expect(res.statusCode).toBe(201);
    expect(Object.keys(res.json()).sort()).toEqual(['estado', 'esperaId', 'numeroRecibo', 'ofertaId', 'posicionEspera', 'reproducida', 'solicitudId'].sort());
    expect(res.json().estado).toBe('CONFIRMADA');
    expect(res.json().numeroRecibo).toMatch(/^REC-\d{4}-\d{6}$/);
  });
  it('sinCupoRespondeLoQueDeclaraElContrato202', async () => {
    await crearOferta(pool, 'SYN-CTR2', 'OF-CTR2', 1, 1);
    const res = await app.inject({ method: 'POST', url: `${BASE_INSCRIPCION}/solicitudes`, headers: { 'x-alumno': 'SYN-CTR2', 'idempotency-key': 'ctr-2' }, payload: { ofertaId: 'OF-CTR2' } });
    expect(res.statusCode).toBe(202);
    expect(Object.keys(res.json()).sort()).toEqual(['estado', 'esperaId', 'numeroRecibo', 'ofertaId', 'posicionEspera', 'reproducida', 'solicitudId'].sort());
    expect(res.json().estado).toBe('EN_ESPERA');
    expect(res.json().numeroRecibo).toBeNull();
  });
  it('ofertasYRecibosRespondenLoQueDeclaraElContrato', async () => {
    await crearOferta(pool, 'SYN-CTR3', 'OF-CTR3', 5, 0);
    const headers = { 'x-alumno': 'SYN-CTR3', 'idempotency-key': 'ctr-3' };
    const alta = await app.inject({ method: 'POST', url: `${BASE_INSCRIPCION}/solicitudes`, headers, payload: { ofertaId: 'OF-CTR3' } });
    const ofertas = await app.inject({ method: 'GET', url: `${BASE_INSCRIPCION}/ofertas?carreraId=TDS`, headers });
    expect(ofertas.statusCode).toBe(200);
    expect(ofertas.json()).toEqual(expect.arrayContaining([expect.objectContaining({ ofertaId: 'OF-CTR3' })]));
    const recibos = await app.inject({ method: 'GET', url: `${BASE_INSCRIPCION}/solicitudes/${alta.json().solicitudId}/recibos`, headers });
    expect(recibos.statusCode).toBe(200);
    expect(recibos.json().length).toBeGreaterThan(0);
    expect(ofertas.json()[0]).toHaveProperty('carreraId');
    expect(recibos.json()[0]).toEqual(expect.objectContaining({ id: expect.any(Number), numeroRecibo: expect.stringMatching(/^REC-\d{4}-\d{6}$/), solicitudId: alta.json().solicitudId, tipo: 'INSCRIPCION', emitidoAt: expect.any(String), contenido: expect.any(String), sha256: expect.any(String) }));
  });
  it('ofertaDeOtraCarreraRespondeProblemaDocumentado422', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OF-CTR4', 5, 0);
    const error = await app.inject({ method: 'POST', url: `${BASE_INSCRIPCION}/solicitudes`, headers: { 'x-alumno': inst, 'idempotency-key': 'ctr-4' }, payload: { ofertaId: 'OF-CTR4', carreraId: 'OTRA' } });
    expect(error.statusCode).toBe(422);
    expect(error.json()).toMatchObject({ codigo: 'oferta_de_otra_carrera' });
  });
});
