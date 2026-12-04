import Fastify from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import type { Principal } from '../../src/platform/auth/index.js';
import { BASE_TICKETS, ROL_MANTENEDOR, default as ticketsPlugin } from '../../src/modules/tickets/index.js';
import { ServicioTickets } from '../../src/modules/tickets/servicio.js';
import { validarDecision, validarTicket } from '../../src/modules/tickets/dtos.js';
import { UnidadTrabajoMemoria } from './memoria.js';
import type { FastifyInstance } from 'fastify';

const ID_INEXISTENTE = '11111111-1111-4111-8111-111111111111';

const CUERPO_VALIDO = {
  ticketKey: 'syn-plugin-01',
  source: 'SYNTHETIC',
  module: 'notas',
  title: 'Nota 6,45 se redondea a 6,4 en vez de 6,5',
  checkId: 'notas.redondeo.media-hacia-arriba',
  input: '6.45',
  expected: '6.5',
};

const ALUMNO: Principal = { subject: 'alumno-demo', tenantId: 'demo', roles: ['ROLE_USER'] };
const MANTENEDOR: Principal = { subject: 'mantenedor-demo', tenantId: 'demo', roles: [ROL_MANTENEDOR] };

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function armar(sesion: Principal | undefined): Promise<FastifyInstance> {
  const instancia = Fastify();
  const servicio = new ServicioTickets(new UnidadTrabajoMemoria());
  await instancia.register(ticketsPlugin, {
    pool: { connect: () => Promise.reject(new Error('no usar pool en tests de plugin')) },
    resolveSesion: () => sesion,
    servicio,
  });
  app = instancia;
  return instancia;
}

describe('validacion de cuerpos (TicketRequest / DecisionRequest)', () => {
  it('acepta un ticket sintetico valido', () => {
    expect(validarTicket(CUERPO_VALIDO).ticketKey).toBe('syn-plugin-01');
  });

  it('rechaza clave fuera de patron, origen desconocido y titulo vacio', () => {
    expect(() => validarTicket({ ...CUERPO_VALIDO, ticketKey: 'ab' })).toThrow();
    expect(() => validarTicket({ ...CUERPO_VALIDO, ticketKey: 'con espacios' })).toThrow();
    expect(() => validarTicket({ ...CUERPO_VALIDO, source: 'OTRO' })).toThrow();
    expect(() => validarTicket({ ...CUERPO_VALIDO, title: '   ' })).toThrow();
    expect(() => validarTicket({ ...CUERPO_VALIDO, title: 'x'.repeat(201) })).toThrow();
    expect(() => validarTicket({ ...CUERPO_VALIDO, input: undefined })).toThrow();
  });

  it('decision: enum obligatorio y nota opcional de hasta 500', () => {
    expect(validarDecision({ decision: 'APPROVE' })).toEqual({ decision: 'APPROVE', note: null });
    expect(() => validarDecision({ decision: 'MERGE' })).toThrow();
    expect(() => validarDecision({ decision: 'REJECT', note: 'x'.repeat(501) })).toThrow();
  });
});

describe('plugin Fastify de tickets', () => {
  it('sin sesion responde 401 vacio y sin Content-Type, como el oraculo', async () => {
    const instancia = await armar(undefined);
    const res = await instancia.inject({ method: 'POST', url: BASE_TICKETS, payload: CUERPO_VALIDO });
    // Oraculo Java (POST tickets sin sesion): 401, sin Content-Type y cuerpo vacio.
    expect(res.statusCode).toBe(401);
    expect(res.headers['content-type']).toBeUndefined();
    expect(res.body).toBe('');
  });

  it('crear responde 201 la primera vez y 200 con la misma clave', async () => {
    const instancia = await armar(ALUMNO);
    const primera = await instancia.inject({ method: 'POST', url: BASE_TICKETS, payload: CUERPO_VALIDO });
    expect(primera.statusCode).toBe(201);
    const id = primera.json().run.id as string;

    const segunda = await instancia.inject({ method: 'POST', url: BASE_TICKETS, payload: CUERPO_VALIDO });
    expect(segunda.statusCode).toBe(200);
    expect(segunda.json().run.id).toBe(id);
  });

  it('cuerpo invalido responde 400 con cuerpo Spring por defecto (oraculo Java)', async () => {
    const instancia = await armar(ALUMNO);
    const res = await instancia.inject({
      method: 'POST', url: BASE_TICKETS, payload: { ...CUERPO_VALIDO, source: 'OTRO' },
    });
    expect(res.statusCode).toBe(400);
    const cuerpo = res.json();
    expect(cuerpo).toMatchObject({ status: 400, error: 'Bad Request', path: BASE_TICKETS });
    expect(typeof cuerpo.timestamp).toBe('string');
    expect(cuerpo.codigo).toBeUndefined();
  });

  it('id con formato invalido responde 400 y uno inexistente 404', async () => {
    const instancia = await armar(ALUMNO);
    const malo = await instancia.inject({ method: 'GET', url: `${BASE_TICKETS}/no-es-uuid` });
    expect(malo.statusCode).toBe(400);
    const inexistente = await instancia.inject({ method: 'GET', url: `${BASE_TICKETS}/${ID_INEXISTENTE}` });
    expect(inexistente.statusCode).toBe(404);
  });

  it('stages/run lleva el borrador a PR_DRAFTED con evidencia roja y verde', async () => {
    const instancia = await armar(ALUMNO);
    const creado = await instancia.inject({ method: 'POST', url: BASE_TICKETS, payload: CUERPO_VALIDO });
    const id = creado.json().run.id as string;
    const res = await instancia.inject({ method: 'POST', url: `${BASE_TICKETS}/${id}/stages/run` });
    expect(res.statusCode).toBe(200);
    expect(res.json().run.status).toBe('PR_DRAFTED');
    expect(res.json().events).toHaveLength(6);
  });

  it('stages/next con expectedStatus incorrecto responde 409', async () => {
    const instancia = await armar(ALUMNO);
    const creado = await instancia.inject({ method: 'POST', url: BASE_TICKETS, payload: CUERPO_VALIDO });
    const id = creado.json().run.id as string;
    const res = await instancia.inject({
      method: 'POST', url: `${BASE_TICKETS}/${id}/stages/next?expectedStatus=GREEN`,
    });
    expect(res.statusCode).toBe(409);
  });

  it('stages/next con expectedStatus fuera de enum responde 400', async () => {
    const instancia = await armar(ALUMNO);
    const creado = await instancia.inject({ method: 'POST', url: BASE_TICKETS, payload: CUERPO_VALIDO });
    const id = creado.json().run.id as string;
    const res = await instancia.inject({
      method: 'POST', url: `${BASE_TICKETS}/${id}/stages/next?expectedStatus=BASURA`,
    });
    expect(res.statusCode).toBe(400);
  });

  it('la decision exige ROLE_MAINTAINER (403 para alumno)', async () => {
    const instancia = await armar(ALUMNO);
    const creado = await instancia.inject({ method: 'POST', url: BASE_TICKETS, payload: CUERPO_VALIDO });
    const id = creado.json().run.id as string;
    await instancia.inject({ method: 'POST', url: `${BASE_TICKETS}/${id}/stages/run` });
    const res = await instancia.inject({
      method: 'POST', url: `${BASE_TICKETS}/${id}/decision`, payload: { decision: 'APPROVE' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('mantenedor aprueba el borrador y el estado queda APPROVED', async () => {
    const instancia = await armar(MANTENEDOR);
    const creado = await instancia.inject({ method: 'POST', url: BASE_TICKETS, payload: CUERPO_VALIDO });
    const id = creado.json().run.id as string;
    await instancia.inject({ method: 'POST', url: `${BASE_TICKETS}/${id}/stages/run` });
    const res = await instancia.inject({
      method: 'POST', url: `${BASE_TICKETS}/${id}/decision`,
      payload: { decision: 'APPROVE', note: 'revisado' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().run.status).toBe('APPROVED');
    expect(res.json().approval.decidedBy).toBe('mantenedor-demo');
  });
});
