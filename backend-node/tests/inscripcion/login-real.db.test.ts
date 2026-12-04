import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import inscripcionPlugin, { BASE_INSCRIPCION } from '../../src/modules/inscripcion/index.js';
import { createPool } from '../../src/platform/db/pool.js';
import { alumno, crearOferta, nuevaInstitucion } from './db.js';
import type pg from 'pg';
import type { FastifyRequest } from 'fastify';

const URL_DB = process.env['DATABASE_URL'] ?? process.env['SIU_TEST_DB_ADMIN_URL'];
describe('identidad real inscripcion (PostgreSQL)', () => {
  let pool: pg.Pool;
  let app: ReturnType<typeof Fastify>;
  let inst: string;
  beforeAll(async () => {
    if (!URL_DB) throw new Error('DATABASE_URL o SIU_TEST_DB_ADMIN_URL requerido');
    pool = createPool({ url: URL_DB, poolMax: 10, idleTimeoutMs: 1_000, connectionTimeoutMs: 5_000, statementTimeoutMs: 15_000 });
    inst = nuevaInstitucion();
    await crearOferta(pool, inst, 'OFE-2027-BD1', 4, 0);
    app = Fastify({ logger: false });
    await app.register(inscripcionPlugin, { pool, resolveIdentidad: (r: FastifyRequest) => r.headers['x-alumno'] === 'A' ? alumno(inst, 'SYN-A') : r.headers['x-alumno'] === 'B' ? alumno(inst, 'SYN-B') : undefined });
  });
  afterAll(async () => { await app.close(); await pool.end(); });

  it('alumnoAListaOfertasConLoginReal', async () => {
    const response = await app.inject({ method: 'GET', url: `${BASE_INSCRIPCION}/ofertas`, headers: { 'x-alumno': 'A' } });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('OFE-2027-BD1');
  });
  it('alumnoAInscribeConComprobanteYRepetirLaClaveNoDuplica', async () => {
    await crearOferta(pool, inst, 'OFE-LOGIN-REAL-IDEM', 4, 0);
    const headers = { 'x-alumno': 'A', 'idempotency-key': 'login-real-repeated-key' };
    const first = await app.inject({ method: 'POST', url: `${BASE_INSCRIPCION}/solicitudes`, headers, payload: { ofertaId: 'OFE-LOGIN-REAL-IDEM' } });
    expect(first.statusCode).toBe(201);
    expect(first.body).toContain('"reproducida":false');
    const id = first.json().solicitudId as string;
    const repeat = await app.inject({ method: 'POST', url: `${BASE_INSCRIPCION}/solicitudes`, headers, payload: { ofertaId: 'OFE-LOGIN-REAL-IDEM' } });
    expect(repeat.statusCode).toBe(201);
    expect(repeat.json().solicitudId).toBe(id);
    expect(repeat.body).toContain('"reproducida":true');
    const receipts = await app.inject({ method: 'GET', url: `${BASE_INSCRIPCION}/solicitudes/${id}/recibos`, headers: { 'x-alumno': 'A' } });
    expect(receipts.statusCode).toBe(200);
    expect(receipts.json()).not.toEqual([]);
  });

  it('alumnoBNoVeNiModificaDatosDeA', async () => {
    const post = await app.inject({ method: 'POST', url: `${BASE_INSCRIPCION}/solicitudes`, headers: { 'x-alumno': 'A', 'idempotency-key': 'cross-a' }, payload: { ofertaId: 'OFE-2027-BD1' } });
    const solicitud = post.json().solicitudId;
    const own = await app.inject({ method: 'GET', url: `${BASE_INSCRIPCION}/solicitudes`, headers: { 'x-alumno': 'A' } });
    const other = await app.inject({ method: 'GET', url: `${BASE_INSCRIPCION}/solicitudes`, headers: { 'x-alumno': 'B' } });
    expect(own.json().some((s: { id: string }) => s.id === solicitud)).toBe(true);
    expect(other.json().some((s: { id: string }) => s.id === solicitud)).toBe(false);
    const cancel = await app.inject({ method: 'POST', url: `${BASE_INSCRIPCION}/solicitudes/${solicitud}/cancelacion`, headers: { 'x-alumno': 'B' } });
    expect(cancel.statusCode).toBe(404);
    const remains = await app.inject({ method: 'GET', url: `${BASE_INSCRIPCION}/solicitudes`, headers: { 'x-alumno': 'A' } });
    expect(remains.json().find((s: { id: string }) => s.id === solicitud).estado).toBe('CONFIRMADA');
  });
  // Plugin accepts student identities only; it cannot represent an authenticated docente role.
});
