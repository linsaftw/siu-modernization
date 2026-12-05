#!/usr/bin/env node
// Crea una base aislada del run con las migraciones aplicadas (reusa el helper de tests).
// Uso (dentro de scripts/db/test-db.sh run):
//   node scripts/db/prepare-run-db.mjs create <archivo-env>   escribe DATABASE_URL=... (modo 0600), imprime solo el nombre
//   node scripts/db/prepare-run-db.mjs drop <nombre>          borra la base (WITH FORCE)
// Las URLs no se imprimen. Datos sinteticos.
import { chmodSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BACKEND = path.join(RAIZ, 'backend-node');
// pg vive en backend-node/node_modules: se resuelve desde ahi.
const requireBackend = createRequire(path.join(BACKEND, 'package.json'));
const pg = requireBackend('pg');
const { prepararDbAislada } = await import(
  path.join(BACKEND, 'tests', 'soporte', 'dbAislada.ts')
);

const [modo, arg] = process.argv.slice(2);
const admin = process.env['SIU_TEST_DB_ADMIN_URL'];
if (admin === undefined || admin === '') {
  process.stderr.write('falta SIU_TEST_DB_ADMIN_URL (usar scripts/db/test-db.sh run ...)\n');
  process.exit(2);
}

if (modo === 'create') {
  if (arg === undefined) throw new Error('falta archivo de salida');
  // El helper fija process.env.DATABASE_URL; no llamamos cerrar() para que la base sobreviva.
  const base = await prepararDbAislada();
  if (base === undefined) throw new Error('no se creo la base');
  writeFileSync(arg, `DATABASE_URL=${base.url}\n`, { mode: 0o600 });
  chmodSync(arg, 0o600);
  process.stdout.write(`${base.nombre}\n`);
} else if (modo === 'drop') {
  if (arg === undefined || !/^siu_[a-z0-9]{0,24}_[0-9a-f]{8}$/.test(arg)) throw new Error('nombre de base invalido');
  const cli = new pg.Client({ connectionString: admin });
  await cli.connect();
  try {
    await cli.query(`DROP DATABASE IF EXISTS "${arg}" WITH (FORCE)`);
  } finally {
    await cli.end();
  }
  process.stdout.write(`borrada ${arg}\n`);
} else {
  process.stderr.write('uso: create <archivo-env> | drop <nombre>\n');
  process.exit(2);
}
