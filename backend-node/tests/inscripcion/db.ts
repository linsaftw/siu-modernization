/**
 * Helper de PostgreSQL real para las pruebas de inscripcion (G02/G03).
 * Requiere DATABASE_URL apuntando a una base PostgreSQL 17 con las migraciones Flyway del
 * backend Java ya aplicadas (backend/src/main/resources/db/migration, V300-V402). El esquema
 * NO se duplica aqui: es la fuente unica (ADR 0016, punto 8).
 * Sin DATABASE_URL la prueba falla con error claro (la DB es obligatoria; no se simula).
 */
import { randomUUID } from 'node:crypto';
import { createPool } from '../../src/platform/db/pool.js';
import type { AppConfig } from '../../src/platform/config/index.js';
import { ServicioInscripcion, type IdentidadAlumno } from '../../src/modules/inscripcion/servicio.js';
import type pg from 'pg';

export const DATABASE_URL = process.env['DATABASE_URL'];

export interface Entorno {
  readonly pool: pg.Pool;
  readonly servicio: ServicioInscripcion;
  readonly cerrar: () => Promise<void>;
}

export function abrirEntorno(poolMax = 40): Entorno {
  if (DATABASE_URL === undefined || DATABASE_URL === '') {
    throw new Error('Falta DATABASE_URL: las pruebas de inscripcion requieren PostgreSQL 17 con migraciones V3xx-V4xx.');
  }
  const database: AppConfig['database'] = {
    url: DATABASE_URL,
    poolMax,
    idleTimeoutMs: 1_000,
    connectionTimeoutMs: 5_000,
    statementTimeoutMs: 15_000,
  };
  const pool = createPool(database);
  return {
    pool,
    servicio: new ServicioInscripcion(pool),
    cerrar: () => pool.end(),
  };
}

export function nuevaInstitucion(): string {
  return `SYN-${randomUUID().slice(0, 8)}`;
}

export function alumno(institucion: string, id: string): IdentidadAlumno {
  return { institucionId: institucion, alumnoId: id };
}

export async function crearOferta(
  pool: pg.Pool, institucion: string, oferta: string, cupoTotal: number, cupoOcupado: number,
): Promise<void> {
  await pool.query(
    `INSERT INTO inscripcion_oferta
       (institucion_id, oferta_id, codigo, nombre, cupo_total, cupo_ocupado, abierta, baja_hasta)
     VALUES ($1, $2, $3, $4, $5, $6, true, NULL)`,
    [institucion, oferta, `SYN-${oferta}`, `Materia sintetica ${oferta}`, cupoTotal, cupoOcupado],
  );
}

export async function cupoOcupado(pool: pg.Pool, institucion: string, oferta: string): Promise<number> {
  const r = await pool.query(
    'SELECT cupo_ocupado FROM inscripcion_oferta WHERE institucion_id = $1 AND oferta_id = $2',
    [institucion, oferta],
  );
  return Number(r.rows[0]?.cupo_ocupado);
}

export async function contar(pool: pg.Pool, sql: string, institucion: string, extra: unknown[] = []): Promise<number> {
  const r = await pool.query(sql, [institucion, ...extra]);
  return Number(r.rows[0]?.count);
}
