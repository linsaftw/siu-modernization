import pg from '../../backend-node/node_modules/pg/lib/index.js';
import { migrate, loadMigrations } from '../../backend-node/dist/platform/db/migrador/index.js';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL es obligatorio; no se realizan cambios.');
  process.exitCode = 2;
} else {
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  try {
    const migrations = await loadMigrations(new URL('../../backend-node/db/canonico/', import.meta.url).pathname);
    await migrate(pool, migrations);
    console.log(`Migraciones verificadas/aplicadas: ${migrations.length}`);
  } finally {
    await pool.end();
  }
}
