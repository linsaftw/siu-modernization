import pg from '../../backend-node/node_modules/pg/lib/index.js';
import { migrate, loadMigrations } from '../../backend-node/dist/platform/db/migrador/index.js';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL es obligatorio; no se realizan cambios.');
  process.exitCode = 2;
} else {
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  try {
    const todas = await loadMigrations(new URL('../../backend-node/db/canonico/', import.meta.url).pathname);
    const tope = process.env.SIU_MIGRAR_HASTA;
    let migrations = todas;
    if (tope !== undefined && tope !== '') {
      if (!/^\d+$/.test(tope)) {
        console.error(`SIU_MIGRAR_HASTA debe ser un entero de version; recibido '${tope}'.`);
        process.exitCode = 2;
        migrations = null;
      } else {
        migrations = todas.filter((m) => m.version <= Number(tope));
      }
    }
    if (migrations !== null) {
      await migrate(pool, migrations);
      const hasta = tope ? ` (hasta V${tope})` : '';
      console.log(`Migraciones verificadas/aplicadas${hasta}: ${migrations.length} de ${todas.length}`);
    }
  } finally {
    await pool.end();
  }
}
