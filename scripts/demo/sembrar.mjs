// Siembra los usuarios sinteticos de la demo con el build de backend-node (dist/).
// Uso: DATABASE_URL=... node scripts/demo/sembrar.mjs   (requiere `npm run build` en backend-node)
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const dist = path.resolve(import.meta.dirname, '../../backend-node/dist');
const imp = (p) => import(pathToFileURL(path.join(dist, p)).href);
const { ClaveHasher } = await imp('modules/acceso/clave-hasher.js');
const { sembrarAccesoDemo } = await imp('modules/acceso/semilla.js');
const { default: pg } = await import(pathToFileURL(path.resolve(import.meta.dirname, '../../backend-node/node_modules/pg/lib/index.js')).href);
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
await sembrarAccesoDemo(pool, new ClaveHasher(), process.env.DEMO_CLAVE ?? 'Clave-Sintetica-2027!');
await pool.end();
console.log('semilla demo OK');
