/**
 * Helper de PostgreSQL real para las pruebas de notas (port de NotasIntegracionBase.java).
 * Requiere DATABASE_URL apuntando a PostgreSQL 17 con las migraciones Flyway V500 aplicadas
 * (backend/src/main/resources/db/migration). El esquema NO se duplica aqui.
 * Sin DATABASE_URL la prueba falla con error claro (la base es obligatoria; no se simula).
 *
 * La sesion de prueba viaja en la cabecera x-sesion-test (JSON de SesionNotas). Es solo para
 * estas pruebas: la plataforma real la resuelve desde acceso.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import notasPlugin from '../../src/modules/notas/index.js';
import type { SesionNotas } from '../../src/modules/notas/actor.js';

export interface EntornoNotas {
  readonly pool: pg.Pool;
  readonly app: FastifyInstance;
  cerrar(): Promise<void>;
}

function requerirDatabaseUrl(): string {
  const url = process.env['DATABASE_URL'];
  if (url === undefined || url === '') {
    throw new Error('Falta DATABASE_URL: las pruebas de notas requieren PostgreSQL 17 con migraciones V5xx.');
  }
  return url;
}

export function abrirEntornoNotas(): EntornoNotas {
  const pool = new pg.Pool({ connectionString: requerirDatabaseUrl(), max: 10 });
  const app = Fastify();
  void app.register(notasPlugin, {
    pool,
    resolveSesion: (request) => {
      const cabecera = request.headers['x-sesion-test'];
      return typeof cabecera === 'string' ? (JSON.parse(cabecera) as SesionNotas) : undefined;
    },
  });
  return {
    pool,
    app,
    cerrar: async () => {
      await app.close();
      await pool.end();
    },
  };
}

/** Tenant aleatorio para aislar cada prueba (el esquema es compartido). */
export function nuevaInstitucion(): number {
  return Math.floor(Math.random() * 1_000_000_000) + 100_000;
}

export function sesion(usuario: string, institucion: number | undefined, ...roles: string[]): SesionNotas {
  return { usuario, institucion: institucion === undefined ? undefined : String(institucion), roles };
}

export interface RespuestaNotas {
  readonly status: number;
  readonly body: string;
  readonly json: unknown;
}

export async function peticion(
  entorno: EntornoNotas,
  metodo: 'GET' | 'POST' | 'PUT',
  url: string,
  quien: SesionNotas | undefined,
  cuerpo?: string,
): Promise<RespuestaNotas> {
  const headers: Record<string, string> = {};
  if (quien !== undefined) {
    headers['x-sesion-test'] = JSON.stringify(quien);
  }
  if (cuerpo !== undefined) {
    headers['content-type'] = 'application/json';
  }
  const r = await entorno.app.inject({ method: metodo, url, headers, ...(cuerpo !== undefined ? { payload: cuerpo } : {}) });
  let json: unknown = undefined;
  try {
    json = JSON.parse(r.body) as unknown;
  } catch {
    json = undefined;
  }
  return { status: r.statusCode, body: r.body, json };
}

/** Escala 0-10 con {decimales} y aprobacion 4 (como crearEscala en NotasIntegracionBase). */
export async function crearEscala(
  entorno: EntornoNotas,
  admin: SesionNotas,
  nombre: string,
  decimales: number,
): Promise<string> {
  const r = await peticion(entorno, 'POST', '/api/demo/v1/notas/escalas', admin,
    JSON.stringify({ nombre, minimo: 0, maximo: 10, decimales, notaAprobacion: 4 }));
  return String((r.json as { id: string }).id);
}

export async function crearActa(
  entorno: EntornoNotas,
  docente: SesionNotas,
  escalaId: string,
  comision: string,
  ...inscripciones: string[]
): Promise<string> {
  const r = await peticion(entorno, 'POST', '/api/demo/v1/notas/actas', docente,
    JSON.stringify({ comisionId: comision, periodo: '2026-1', escalaId, inscripcionIds: inscripciones }));
  return String((r.json as { id: string }).id);
}
