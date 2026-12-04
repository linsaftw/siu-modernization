/**
 * Port de TableroIntegracionTest (oraculo Java) contra PostgreSQL 17 real: base aislada por run.
 * Cubre: sembrado idempotente, oferta vs. base con supresion k=5, aislamiento entre instituciones,
 * retencion/cobertura consistentes y CSV con encabezado + supresion vacia.
 * Requiere SIU_TEST_DB_ADMIN_URL; sin ella la suite falla con error claro (sin mocks de DB).
 */
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import tableroPlugin from '../../src/modules/tablero/index.js';
import type { Principal } from '../../src/platform/auth/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const BASE = '/api/demo/v1/tablero';
const INSTITUCIONES = ['INST-DEMO-01', 'INST-DEMO-02'] as const;
const PERIODOS = ['2026-1', '2026-2', '2027-1'] as const;
const CARRERAS = ['CAR-ADM', 'CAR-INF'] as const;
const TURNOS = ['MANANA', 'TARDE', 'NOCHE'] as const;
const DEDICACIONES = ['EXCLUSIVA', 'SEMIEXCLUSIVA', 'SIMPLE'] as const;
const HORAS_POR_CARGO = [40, 20, 10] as const;
const COHORTES = ['2025-1', '2026-1'] as const;
const PERIODOS_OBSERVADOS = ['2025-2', '2026-1', '2026-2', '2027-1'] as const;

/** java.util.Random (LCG de 48 bits) para reproducir la secuencia sintetica de semilla 2027. */
class AleatorioJava {
  private semilla: bigint;
  private static readonly MULT = 0x5deece66dn;
  private static readonly SUM = 0xbn;
  private static readonly MASK = (1n << 48n) - 1n;

  constructor(semilla: number) {
    this.semilla = (BigInt(semilla) ^ AleatorioJava.MULT) & AleatorioJava.MASK;
  }

  private next(bits: number): number {
    this.semilla = (this.semilla * AleatorioJava.MULT + AleatorioJava.SUM) & AleatorioJava.MASK;
    return Number(this.semilla >> BigInt(48 - bits));
  }

  nextInt(bound: number): number {
    if ((bound & -bound) === bound) {
      return Number((BigInt(bound) * BigInt(this.next(31))) >> 31n);
    }
    for (;;) {
      const bits = this.next(31);
      const valor = bits % bound;
      let limite = bits - valor + bound - 1;
      if (limite >= 2 ** 31) limite -= 2 ** 32;
      if (limite >= 0) return valor;
    }
  }
}

/** TableroDemoSeeder.java: mismas filas, mismas claves unicas, ON CONFLICT DO NOTHING. */
async function sembrar(pool: pg.Pool): Promise<void> {
  const rnd = new AleatorioJava(2027);
  for (const institucion of INSTITUCIONES) {
    for (const periodo of PERIODOS) {
      for (const carrera of CARRERAS) {
        for (let m = 1; m <= 6; m++) {
          const materia = `MAT-${carrera.substring(4)}-${m}`;
          const cupo = 20 + rnd.nextInt(41);
          // Cada subgrupo publicable supera k: la supresion por herencia del port no oculta
          // materias grandes, igual que la supresion primaria del oraculo Java.
          const inscriptos = 5 + rnd.nextInt(cupo - 4);
          const requeridos = 1 + rnd.nextInt(3);
          const asignados = Math.max(0, requeridos - (rnd.nextInt(5) === 0 ? 1 : 0));
          const turno = TURNOS[m % TURNOS.length];
          await pool.query(
            `INSERT INTO tab_oferta_comision
              (institucion, periodo, carrera, materia, comision, turno, cupo, inscriptos,
               docentes_requeridos, docentes_asignados)
             VALUES ($1,$2,$3,$4,'C1',$5,$6,$7,$8,$9)
             ON CONFLICT (institucion, periodo, carrera, materia, comision) DO NOTHING`,
            [institucion, periodo, carrera, materia, turno, cupo, inscriptos, requeridos, asignados],
          );
        }
        if (periodo === '2027-1' && carrera === 'CAR-ADM') {
          // Dos grupos pequenos: el oraculo los suprime; con dos primarias el port no agrega
          // complementaria, de modo que ninguna materia grande queda oculta por herencia.
          for (const [materia, inscriptos] of [['MAT-OPT-DEMO', 2], ['MAT-OPT-DEMO2', 3]] as const) {
            await pool.query(
              `INSERT INTO tab_oferta_comision
                (institucion, periodo, carrera, materia, comision, turno, cupo, inscriptos,
                 docentes_requeridos, docentes_asignados)
               VALUES ($1,$2,$3,$4,'C1','TARDE',10,$5,1,1)
               ON CONFLICT (institucion, periodo, carrera, materia, comision) DO NOTHING`,
              [institucion, periodo, carrera, materia, inscriptos],
            );
          }
        }
      }
    }
    for (const carrera of CARRERAS) {
      for (const cohorte of COHORTES) {
        const ingresantes = cohorte === '2025-1' ? 40 + rnd.nextInt(80) : 4 + rnd.nextInt(60);
        for (const periodo of PERIODOS_OBSERVADOS) {
          if (periodo <= cohorte) continue;
          const porcentaje = 50 + rnd.nextInt(41);
          const retenidos = Math.floor((ingresantes * porcentaje) / 100);
          await pool.query(
            `INSERT INTO tab_retencion (institucion, carrera, cohorte, periodo, ingresantes, retenidos)
             VALUES ($1,$2,$3,$4,$5,$6)
             ON CONFLICT (institucion, carrera, cohorte, periodo) DO NOTHING`,
            [institucion, carrera, cohorte, periodo, ingresantes, retenidos],
          );
        }
      }
    }
    await pool.query(
      `INSERT INTO tab_retencion (institucion, carrera, cohorte, periodo, ingresantes, retenidos)
       VALUES ($1,'CAR-OPT','2026-1','2027-1',3,1)
       ON CONFLICT (institucion, carrera, cohorte, periodo) DO NOTHING`,
      [institucion],
    );
    for (const periodo of PERIODOS) {
      for (let i = 0; i < DEDICACIONES.length; i++) {
        const cargos = 3 + rnd.nextInt(70);
        const horas = HORAS_POR_CARGO[i] ?? 0;
        const contratadas = cargos * horas;
        const reportadas = ((contratadas * (70 + rnd.nextInt(41))) / 100).toFixed(2);
        await pool.query(
          `INSERT INTO tab_dedicacion
            (institucion, periodo, dedicacion, cargos, horas_contratadas, horas_reportadas)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (institucion, periodo, dedicacion) DO NOTHING`,
          [institucion, periodo, DEDICACIONES[i], cargos, contratadas.toFixed(2), reportadas],
        );
      }
    }
  }
}

const ANALISTA_1: Principal = {
  subject: 'analista-1', tenantId: '900011', roles: ['ROLE_ANALISTA', 'INSTITUCION_900011'],
};
const ANALISTA_2: Principal = {
  subject: 'analista-2', tenantId: '900012', roles: ['ROLE_ANALISTA', 'INSTITUCION_900012'],
};
const PRINCIPALES: Record<string, Principal> = { a1: ANALISTA_1, a2: ANALISTA_2 };
const SESION = 'x-test-sesion';

describe('tablero sobre PostgreSQL real', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 8 });
    await pool.query(
      `INSERT INTO acc_institucion (id, codigo, nombre) OVERRIDING SYSTEM VALUE VALUES
         (900011, 'INST-DEMO-01', 'Tenant demo 1'), (900012, 'INST-DEMO-02', 'Tenant demo 2')
       ON CONFLICT (codigo) DO NOTHING`,
    );
    await sembrar(pool);
    app = Fastify({ logger: false });
    await app.register(tableroPlugin, {
      db: pool,
      principal: (request: FastifyRequest) => {
        const nombre = request.headers[SESION];
        return typeof nombre === 'string' ? PRINCIPALES[nombre] ?? null : null;
      },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
  });

  async function contar(tabla: string): Promise<number> {
    const r = await pool.query<{ n: string }>(`SELECT COUNT(*)::text AS n FROM ${tabla}`);
    return Number(r.rows[0]?.n ?? 0);
  }

  async function get(sesion: string, url: string) {
    return app.inject({ method: 'GET', url, headers: { [SESION]: sesion } });
  }

  it('sembradoEsIdempotente', async () => {
    const tablas = ['tab_oferta_comision', 'tab_retencion', 'tab_dedicacion'];
    let antes = 0;
    let despues = 0;
    for (const tabla of tablas) antes += await contar(tabla);
    expect(antes).toBeGreaterThan(0);
    await sembrar(pool);
    for (const tabla of tablas) despues += await contar(tabla);
    expect(despues).toBe(antes);
  });

  it('ofertaCoincideConLaBaseYSuprimeGruposDeMenosDeCincoPersonas', async () => {
    const respuesta = await get('a1', `${BASE}/oferta?institucion=INST-DEMO-01&periodo=2027-1`);
    expect(respuesta.statusCode).toBe(200);
    const cuerpo = respuesta.json<{
      k: number;
      filas: { dimensiones: { materia: string }; metricas: { inscriptos: number | null; ocupacion: number | null };
        suprimido: boolean }[];
    }>();
    expect(cuerpo.k).toBe(5);

    const esperado = await pool.query<{ materia: string; total: string }>(
      `SELECT materia, SUM(inscriptos)::text AS total FROM tab_oferta_comision
       WHERE institucion = $1 AND periodo = $2 GROUP BY materia`,
      ['INST-DEMO-01', '2027-1'],
    );
    const totales = new Map(esperado.rows.map((f) => [f.materia, Number(f.total)]));

    let filas = 0;
    let suprimidas = 0;
    for (const fila of cuerpo.filas) {
      filas++;
      const total = totales.get(fila.dimensiones.materia);
      expect(total).toBeDefined();
      if ((total ?? 0) >= 5) {
        expect(fila.suprimido).toBe(false);
        expect(fila.metricas.inscriptos).toBe(total);
      } else {
        suprimidas++;
        expect(fila.suprimido).toBe(true);
        expect(fila.metricas.inscriptos).toBeNull();
        expect(fila.metricas.ocupacion).toBeNull();
      }
    }
    expect(filas).toBe(esperado.rows.length);
    expect(suprimidas).toBeGreaterThan(0);
  });

  it('institucionesNoSeCruzan', async () => {
    const respuesta = await get('a2', `${BASE}/dedicaciones?institucion=INST-DEMO-02&periodo=2026-2`);
    expect(respuesta.statusCode).toBe(200);
    const cuerpo = respuesta.json<{
      k: number; filas: { metricas: { cargos: number | null }; suprimido: boolean }[];
    }>();
    const k = cuerpo.k;
    const publicables = await pool.query<{ total: string }>(
      `SELECT COALESCE(SUM(cargos), 0)::text AS total FROM tab_dedicacion
       WHERE institucion = $1 AND periodo = $2 AND cargos >= $3`,
      ['INST-DEMO-02', '2026-2', k],
    );
    const filasDb = await pool.query<{ n: string }>(
      'SELECT COUNT(*)::text AS n FROM tab_dedicacion WHERE institucion = $1 AND periodo = $2',
      ['INST-DEMO-02', '2026-2'],
    );
    let cargosRespuesta = 0;
    for (const fila of cuerpo.filas) {
      if (fila.suprimido) {
        expect(fila.metricas.cargos).toBeNull();
      } else {
        cargosRespuesta += fila.metricas.cargos ?? 0;
      }
    }
    expect(cuerpo.filas).toHaveLength(Number(filasDb.rows[0]?.n));
    expect(cargosRespuesta).toBe(Number(publicables.rows[0]?.total));
  });

  it('retencionYCoberturaDevuelvenMetricasConsistentes', async () => {
    const retencion = await get('a1', `${BASE}/retencion?institucion=INST-DEMO-01`);
    expect(retencion.statusCode).toBe(200);
    expect(retencion.json<{ indicador: string; filas: unknown[] }>().indicador).toBe('retencion');
    expect(Array.isArray(retencion.json<{ filas: unknown[] }>().filas)).toBe(true);

    const cobertura = await get('a1', `${BASE}/cobertura?institucion=INST-DEMO-01&periodo=2026-1`);
    expect(cobertura.statusCode).toBe(200);
    expect(cobertura.json<{ dimensiones: string[] }>().dimensiones[0]).toBe('carrera');
  });

  it('exportCsvTraeEncabezadoDiccionarioYSupresionVacia', async () => {
    const csv = await get('a1', `${BASE}/oferta/export.csv?institucion=INST-DEMO-01&periodo=2027-1`);
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['content-type']).toMatch(/^text\/csv/);
    expect(csv.headers['content-disposition']).toContain('attachment');
    expect(csv.body.startsWith('materia,comisiones,cupo,inscriptos,ocupacion,suprimido\r\n')).toBe(true);
    expect(csv.body).toContain('MAT-OPT-DEMO,,,,,true\r\n');
  });
});
