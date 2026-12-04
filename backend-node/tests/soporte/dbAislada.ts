/**
 * Base PostgreSQL aislada por run para las pruebas *.db.test.ts.
 *
 * Un PostgreSQL 17 compartido (scripts/db/test-db.sh) aloja una base por run: `siu_<runid>_<hex>`.
 * Se crea, se aplican en orden las migraciones (backend/src/main/resources/db/migration V*.sql y
 * backend-node/db/migrations V*.sql) y se borra al cerrar. Sin Docker por test.
 *
 * Admin: SIU_TEST_DB_ADMIN_URL (o DATABASE_URL como respaldo). Sin admin la prueba FALLA con error claro:
 * la base de test es obligatoria, nunca se omite.
 * La URL de la base no se imprime en logs.
 */
import { randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const RAIZ_BACKEND_NODE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RAIZ_REPO = path.resolve(RAIZ_BACKEND_NODE, '..');
const DIRS_MIGRACIONES = [
  path.join(RAIZ_REPO, 'backend', 'src', 'main', 'resources', 'db', 'migration'),
  path.join(RAIZ_BACKEND_NODE, 'db', 'migrations'),
];

export interface DbAislada {
  /** URL de la base del run. Solo para uso interno de la prueba. */
  readonly url: string;
  readonly nombre: string;
  /** Borra la base (WITH FORCE) y restaura DATABASE_URL. */
  cerrar(): Promise<void>;
}

/** URL del PostgreSQL de administracion. Lanza si falta: la base de test es obligatoria. */
export function urlAdmin(): string {
  const admin = process.env['SIU_TEST_DB_ADMIN_URL'] ?? process.env['DATABASE_URL'];
  if (admin === undefined || admin === '') {
    throw new Error(
      'Falta la base de test: define SIU_TEST_DB_ADMIN_URL (o DATABASE_URL). Ej.: ' +
        'postgres://siu_test:siu_test_local@127.0.0.1:55432/postgres',
    );
  }
  return admin;
}

function nombreBase(): string {
  const runId = (process.env['SIU_RUN_ID'] ?? 'local').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
  return `siu_${runId}_${randomBytes(4).toString('hex')}`;
}

interface Migracion {
  readonly version: number;
  readonly archivo: string;
  readonly sql: string;
}

async function leerMigraciones(): Promise<Migracion[]> {
  const todas: Migracion[] = [];
  for (const dir of DIRS_MIGRACIONES) {
    let entradas: string[];
    try {
      entradas = await readdir(dir);
    } catch {
      continue;
    }
    for (const archivo of entradas) {
      const m = /^V(\d+)__.+\.sql$/.exec(archivo);
      if (m === null) continue;
      const sql = await readFile(path.join(dir, archivo), 'utf8');
      todas.push({ version: Number(m[1]), archivo, sql });
    }
  }
  todas.sort((a, b) => a.version - b.version || a.archivo.localeCompare(b.archivo));
  for (let i = 1; i < todas.length; i++) {
    if (todas[i]!.version === todas[i - 1]!.version) {
      throw new Error(`migracion duplicada V${todas[i]!.version}: ${todas[i - 1]!.archivo} y ${todas[i]!.archivo}`);
    }
  }
  return todas;
}

/**
 * Crea la base del run, aplica migraciones y fija DATABASE_URL a la base aislada.
 * Lanza si no hay admin configurado (la prueba falla con error claro).
 */
export async function prepararDbAislada(): Promise<DbAislada> {
  const admin = urlAdmin();

  const nombre = nombreBase();
  const adminCli = new pg.Client({ connectionString: admin });
  await adminCli.connect();
  try {
    await adminCli.query(`CREATE DATABASE "${nombre}"`);
  } finally {
    await adminCli.end();
  }

  const destino = new URL(admin);
  destino.pathname = `/${nombre}`;
  const url = destino.toString();

  const cli = new pg.Client({ connectionString: url });
  await cli.connect();
  try {
    for (const m of await leerMigraciones()) {
      await cli.query(m.sql);
    }
  } catch (error) {
    await cli.end();
    await soltar(admin, nombre);
    throw error;
  }
  await cli.end();

  const previa = process.env['DATABASE_URL'];
  process.env['DATABASE_URL'] = url;
  return {
    url,
    nombre,
    cerrar: async () => {
      if (previa === undefined) delete process.env['DATABASE_URL'];
      else process.env['DATABASE_URL'] = previa;
      await soltar(admin, nombre);
    },
  };
}

async function soltar(admin: string, nombre: string): Promise<void> {
  const cli = new pg.Client({ connectionString: admin });
  await cli.connect();
  try {
    await cli.query(`DROP DATABASE IF EXISTS "${nombre}" WITH (FORCE)`);
  } finally {
    await cli.end();
  }
}
