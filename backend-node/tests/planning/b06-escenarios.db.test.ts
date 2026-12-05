/**
 * B06 escenarios sobre PostgreSQL real: supuestos explicitos, sin doble conteo, sin extrapolacion,
 * supresion k<5, idempotencia y aislamiento por institucion. Requiere SIU_TEST_DB_ADMIN_URL.
 */
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import escenariosPlugin, { BASE_ESCENARIOS } from '../../src/modules/planning/escenarios/rutas.js';
import type { PrincipalAcceso } from '../../src/platform/auth/principal.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const CABECERA_SESION = 'x-test-sesion';

describe('B06 escenarios: supuestos, sin doble conteo y aislamiento (PostgreSQL real)', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let idA: number;
  let idB: number;
  let usuarios: Record<string, PrincipalAcceso>;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 4 });
    await pool.query(
      "INSERT INTO acc_institucion (codigo, nombre) VALUES ('B06-A', 'Sintetica A'), ('B06-B', 'Sintetica B') " +
        'ON CONFLICT (codigo) DO NOTHING',
    );
    const filas = await pool.query<{ codigo: string; id: string }>(
      "SELECT codigo, id::text AS id FROM acc_institucion WHERE codigo IN ('B06-A', 'B06-B')");
    idA = Number(filas.rows.find((f) => f.codigo === 'B06-A')!.id);
    idB = Number(filas.rows.find((f) => f.codigo === 'B06-B')!.id);
    usuarios = {
      adminA: { id: 1, institucionId: idA, usuario: 'admin.a', rol: 'ADMIN', institucionCodigo: 'B06-A' },
      analistaA: { id: 2, institucionId: idA, usuario: 'analista.a', rol: 'ANALISTA', institucionCodigo: 'B06-A' },
      adminB: { id: 3, institucionId: idB, usuario: 'admin.b', rol: 'ADMIN', institucionCodigo: 'B06-B' },
      docenteA: { id: 4, institucionId: idA, usuario: 'docente.a', rol: 'DOCENTE', institucionCodigo: 'B06-A' },
    };
    app = Fastify({ logger: false });
    await app.register(escenariosPlugin, {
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

  async function enviar(metodo: 'GET' | 'POST', url: string, sesion: string, cuerpo?: object) {
    return app.inject({
      method: metodo,
      url,
      headers: { [CABECERA_SESION]: sesion },
      ...(cuerpo === undefined ? {} : { payload: cuerpo }),
    });
  }

  async function crear(sesion: string, codigo: string): Promise<string> {
    const r = await enviar('POST', BASE_ESCENARIOS, sesion, { codigo, nombre: `Escenario ${codigo}` });
    expect(r.statusCode).toBe(201);
    return (r.json() as { id: string }).id;
  }

  const supuestoTasa = (valor: string) => ({
    clave: 'tasa_continuidad',
    valor,
    fuente: 'cohorte-sintetica-2026',
    nota: 'Tasa observada en cohorte sintetica; revision humana requerida',
  });

  it('crea escenario, rechaza codigo duplicado con 409 y bloquea rol no autorizado con 403', async () => {
    await crear('adminA', 'DUP-1');
    const dup = await enviar('POST', BASE_ESCENARIOS, 'adminA', { codigo: 'DUP-1', nombre: 'otro' });
    expect(dup.statusCode).toBe(409);
    expect(dup.headers['content-type']).toContain('application/problem+json');
    const docente = await enviar('POST', BASE_ESCENARIOS, 'docenteA', { codigo: 'DOC-1', nombre: 'x' });
    expect(docente.statusCode).toBe(403);
  });

  it('sin doble conteo: la misma persona por dos fuentes cuenta una vez y el lote repetido es idempotente', async () => {
    const id = await crear('adminA', 'DC-1');
    const url = `${BASE_ESCENARIOS}/${id}/poblacion`;
    const uno = await enviar('POST', url, 'adminA', { fuente: 'csv', personas: ['P1', 'P2', 'P3', 'P4', 'P5', 'P1'] });
    expect(uno.json()).toEqual({ insertadas: 5, existentes: 0 });
    const otra = await enviar('POST', url, 'analistaA', { fuente: 'export', personas: ['P3', 'P4', 'P5', 'P6', 'P7'] });
    expect(otra.json()).toEqual({ insertadas: 2, existentes: 3 });
    const repetido = await enviar('POST', url, 'adminA', { fuente: 'csv', personas: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'] });
    expect(repetido.json()).toEqual({ insertadas: 0, existentes: 7 });
  });

  it('calcula base x tasa con aritmetica exacta y no supera la base (sin extrapolacion)', async () => {
    const id = await crear('adminA', 'EXACTO-1');
    await enviar('POST', `${BASE_ESCENARIOS}/${id}/poblacion`, 'adminA', {
      fuente: 'csv',
      personas: Array.from({ length: 10 }, (_, i) => `E${i}`),
    });
    expect((await enviar('POST', `${BASE_ESCENARIOS}/${id}/supuestos`, 'adminA', supuestoTasa('0.85'))).statusCode).toBe(201);
    const r = (await enviar('GET', `${BASE_ESCENARIOS}/${id}/resultado`, 'analistaA')).json() as {
      baseN: number; proyectado: string; suprimido: boolean; tasaContinuidad: string;
    };
    expect(r).toMatchObject({ baseN: 10, proyectado: '8.50', suprimido: false, tasaContinuidad: '0.85' });

    const tope = await crear('adminA', 'TOPE-1');
    await enviar('POST', `${BASE_ESCENARIOS}/${tope}/poblacion`, 'adminA', {
      fuente: 'csv',
      personas: Array.from({ length: 10 }, (_, i) => `T${i}`),
    });
    await enviar('POST', `${BASE_ESCENARIOS}/${tope}/supuestos`, 'adminA', supuestoTasa('1.000000'));
    const t = (await enviar('GET', `${BASE_ESCENARIOS}/${tope}/resultado`, 'adminA')).json() as { proyectado: string };
    expect(t.proyectado).toBe('10.00');
    const fuera = await enviar('POST', `${BASE_ESCENARIOS}/${tope}/supuestos`, 'adminA', {
      clave: 'otra', valor: '1.5', fuente: 'f', nota: 'n',
    });
    expect(fuera.statusCode).toBe(400);
  });

  it('sin supuesto de tasa no hay cifra (422) y con base menor a k=5 se suprime la cifra', async () => {
    const sinTasa = await crear('adminA', 'SIN-TASA');
    await enviar('POST', `${BASE_ESCENARIOS}/${sinTasa}/poblacion`, 'adminA', {
      fuente: 'csv', personas: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'],
    });
    expect((await enviar('GET', `${BASE_ESCENARIOS}/${sinTasa}/resultado`, 'adminA')).statusCode).toBe(422);

    const pequeno = await crear('adminA', 'K-MENOR');
    await enviar('POST', `${BASE_ESCENARIOS}/${pequeno}/poblacion`, 'adminA', {
      fuente: 'csv', personas: ['K1', 'K2', 'K3', 'K4'],
    });
    await enviar('POST', `${BASE_ESCENARIOS}/${pequeno}/supuestos`, 'adminA', supuestoTasa('0.5'));
    const r = (await enviar('GET', `${BASE_ESCENARIOS}/${pequeno}/resultado`, 'adminA')).json() as {
      proyectado: unknown; suprimido: boolean; baseN: unknown;
    };
    expect(r).toMatchObject({ proyectado: null, suprimido: true, baseN: null });
  });

  it('supuestos idempotentes: mismo valor repetido da 200; cambiar el valor da 409', async () => {
    const id = await crear('adminA', 'SUP-IDEM');
    const url = `${BASE_ESCENARIOS}/${id}/supuestos`;
    expect((await enviar('POST', url, 'adminA', supuestoTasa('0.7'))).statusCode).toBe(201);
    expect((await enviar('POST', url, 'adminA', supuestoTasa('0.7'))).statusCode).toBe(200);
    const cambio = await enviar('POST', url, 'adminA', supuestoTasa('0.9'));
    expect(cambio.statusCode).toBe(409);
    const fila = await pool.query<{ valor: string }>(
      "SELECT valor FROM plan_escenario_supuesto WHERE escenario_id = $1 AND clave = 'tasa_continuidad'", [id]);
    expect(fila.rows[0]?.valor).toBe('0.7');
  });

  it('aislamiento por institucion: la otra institucion no ve ni escribe el escenario (404)', async () => {
    const id = await crear('adminA', 'AISLADO-A');
    expect((await enviar('GET', `${BASE_ESCENARIOS}/${id}/resultado`, 'adminB')).statusCode).toBe(404);
    const escribe = await enviar('POST', `${BASE_ESCENARIOS}/${id}/poblacion`, 'adminB', {
      fuente: 'csv', personas: ['X1'],
    });
    expect(escribe.statusCode).toBe(404);
    const filas = await pool.query<{ n: string }>(
      'SELECT count(*)::text AS n FROM plan_escenario_poblacion WHERE escenario_id = $1', [id]);
    expect(filas.rows[0]?.n).toBe('0');
  });
});
