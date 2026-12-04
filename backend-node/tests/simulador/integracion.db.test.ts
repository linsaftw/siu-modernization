/**
 * Integracion del simulador W03 contra PostgreSQL real (base aislada por run, migraciones V900).
 * Port de SimuladorIntegracionTest.java: persiste corridas reproducibles, recalcula con hash distinto
 * y filtra el listado por institucion y periodo. Sin base de test la suite falla con error claro.
 */
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import simuladorPlugin from '../../src/modules/simulador/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const BASE = '/api/demo/v1/simulador/escenarios';
const CABECERA_SESION = 'x-test-sesion';
const SESION = { usuario: 'analista-demo' };

interface Corrida {
  corrida: { hashEntradas: string; escenarioVersion: number };
  resultado: {
    horasFrenteRequeridas: number;
    horasFrenteAsignadas: number;
    coberturaFrentePct: number;
    horasAsignadasSemana: { base: number };
    sinCupoBase: number;
    violaciones: { codigo: string }[];
    hashEntradas: string;
  };
}

describe('simulador sobre PostgreSQL real', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 8 });
    app = Fastify({ logger: false });
    await app.register(simuladorPlugin, {
      pool,
      resolveSesion: (request: FastifyRequest) =>
        request.headers[CABECERA_SESION] === SESION.usuario ? SESION : undefined,
    });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
  });

  function sesion(metodo: 'GET' | 'POST' | 'PUT', url: string, cuerpo?: unknown) {
    return app.inject({
      method: metodo,
      url,
      headers: cuerpo === undefined ? { [CABECERA_SESION]: SESION.usuario } : { [CABECERA_SESION]: SESION.usuario, 'content-type': 'application/json' },
      ...(cuerpo === undefined ? {} : { payload: JSON.stringify(cuerpo) }),
    });
  }

  async function crearEscenario(institucion: string, periodo: string, nombre: string, semanas: number,
    costo: number): Promise<string> {
    const r = await sesion('POST', BASE, {
      institucion, periodo, nombre, semanasDictado: semanas, costoHoraReferencia: costo,
    });
    expect(r.statusCode).toBe(201);
    return r.json<{ id: string }>().id;
  }

  async function agregarDocente(escId: string, codigo: string, contratadas: number, reportadas: number | null) {
    const r = await sesion('POST', `${BASE}/${escId}/docentes`, {
      codigo, horasContratadas: contratadas, horasReportadas: reportadas,
    });
    expect(r.statusCode).toBe(201);
    return r.json<{ id: string }>().id;
  }

  async function agregarComision(escId: string, materia: string, comision: string, cupo: number,
    alumnos: number, frente: number, noDoc: number, docenteCodigo: string | null): Promise<string> {
    const r = await sesion('POST', `${BASE}/${escId}/comisiones`, {
      materia, comision, cupoMaximo: cupo, alumnosEsperados: alumnos,
      horasFrenteSemana: frente, horasNoDocentesSemana: noDoc, docenteCodigo,
    });
    expect(r.statusCode).toBe(201);
    return r.json<{ id: string }>().id;
  }

  it('flujoCompletoPersisteCorridaYLaRecalculaConHashDistinto', async () => {
    const escId = await crearEscenario('INST-DEMO', '2027-1', `Escenario sintetico ${randomUUID()}`, 10, 2.00);
    await agregarDocente(escId, 'DOC-01', 20, 18);
    await agregarDocente(escId, 'DOC-02', 10, null);
    await agregarComision(escId, 'MAT-A', 'C1', 30, 25, 4, 2, 'DOC-01');
    await agregarComision(escId, 'MAT-A', 'C2', 30, 40, 4, 2, 'DOC-01');
    const sinDocente = await agregarComision(escId, 'MAT-B', 'C1', 20, 15, 6, 3, null);
    await agregarComision(escId, 'MAT-B', 'C2', 20, 18, 6, 3, 'DOC-02');
    const restriccion = await sesion('POST', `${BASE}/${escId}/restricciones`,
      { tipo: 'HORAS_TOTAL_MAX_DOCENTE', valor: 10 });
    expect(restriccion.statusCode).toBe(201);

    const corrida1 = await sesion('POST', `${BASE}/${escId}/corridas`);
    expect(corrida1.statusCode, corrida1.body).toBe(201);
    const c1 = corrida1.json<Corrida>();
    expect(c1.resultado.horasFrenteRequeridas).toBe(20);
    expect(c1.resultado.horasFrenteAsignadas).toBe(14);
    expect(c1.resultado.coberturaFrentePct).toBe(70);
    expect(c1.resultado.horasAsignadasSemana.base).toBe(21);
    expect(c1.resultado.sinCupoBase).toBe(10);
    expect(c1.resultado.violaciones.map((v) => v.codigo)).toEqual(
      expect.arrayContaining(['SIN_DOCENTE', 'SIN_CUPO', 'TOTAL_SUPERA_MAXIMO']));
    const hash1 = c1.corrida.hashEntradas;
    expect(hash1).toMatch(/^[0-9a-f]{64}$/);

    // El resultado vivo y la corrida persistida comparten hash: la corrida es reproducible.
    const vivo = await sesion('GET', `${BASE}/${escId}/resultado`);
    expect(vivo.statusCode).toBe(200);
    expect(vivo.json<{ hashEntradas: string }>().hashEntradas).toBe(hash1);

    const asignada = await sesion('PUT', `${BASE}/${escId}/comisiones/${sinDocente}/docente`,
      { docenteCodigo: 'DOC-01' });
    expect(asignada.statusCode).toBe(200);
    expect(asignada.json<{ docenteCodigo: string }>().docenteCodigo).toBe('DOC-01');

    const corrida2 = await sesion('POST', `${BASE}/${escId}/corridas`);
    expect(corrida2.statusCode).toBe(201);
    const c2 = corrida2.json<Corrida>();
    expect(c2.corrida.hashEntradas).not.toBe(hash1);
    expect(c2.corrida.escenarioVersion).toBeGreaterThan(c1.corrida.escenarioVersion);
    expect(c2.resultado.coberturaFrentePct).toBe(100);

    const historial = await sesion('GET', `${BASE}/${escId}/corridas`);
    expect(historial.statusCode).toBe(200);
    expect(historial.json<unknown[]>()).toHaveLength(2);

    const detalle = await sesion('GET', `${BASE}/${escId}`);
    expect(detalle.statusCode).toBe(200);
    const d = detalle.json<{ docentes: unknown[]; comisiones: unknown[] }>();
    expect(d.docentes).toHaveLength(2);
    expect(d.comisiones).toHaveLength(4);
  });

  it('listadoFiltraPorInstitucionYPeriodo', async () => {
    const periodo = `2099-${randomUUID().slice(0, 6)}`;
    await crearEscenario('INST-FILTRO', periodo, 'Sintetico', 12, 1500.50);

    const lista = await sesion('GET', `${BASE}?institucion=INST-FILTRO&periodo=${periodo}`);
    expect(lista.statusCode).toBe(200);
    const filas = lista.json<{ incertidumbre: number }[]>();
    expect(filas).toHaveLength(1);
    expect(filas[0]!.incertidumbre).toBeCloseTo(0.1, 6);
  });
});
