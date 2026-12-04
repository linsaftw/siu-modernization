#!/usr/bin/env node
// Siembra idempotente de cuentas demo sinteticas en la base del run (usa dist/ compilado).
// Uso: DATABASE_URL=... node scripts/smoke/sembrar-acceso.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'backend-node');
const requireBackend = createRequire(path.join(BACKEND, 'package.json'));
const pg = requireBackend('pg');
const { sembrarAccesoDemo } = await import(path.join(BACKEND, 'dist', 'modules', 'acceso', 'semilla.js'));
const { ClaveHasher } = await import(path.join(BACKEND, 'dist', 'modules', 'acceso', 'clave-hasher.js'));

const pool = new pg.Pool({ connectionString: process.env['DATABASE_URL'], max: 2 });
try {
  await sembrarAccesoDemo(pool, new ClaveHasher());
  process.stdout.write('semilla acceso OK\n');
} finally {
  await pool.end();
}
