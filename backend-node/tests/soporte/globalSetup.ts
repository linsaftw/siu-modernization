import { prepararDbAislada, type DbAislada } from './dbAislada.js';

let db: DbAislada | undefined;

/** Una base aislada por run de Vitest; los workers heredan DATABASE_URL. Sin admin no hace nada. */
export async function setup(): Promise<void> {
  db = await prepararDbAislada();
}

export async function teardown(): Promise<void> {
  await db?.cerrar();
}
