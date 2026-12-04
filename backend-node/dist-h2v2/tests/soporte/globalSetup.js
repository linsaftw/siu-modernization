import { prepararDbAislada } from './dbAislada.js';
let db;
/** Una base aislada por run de Vitest; los workers heredan DATABASE_URL. Sin admin no hace nada. */
export async function setup() {
    db = await prepararDbAislada();
}
export async function teardown() {
    await db?.cerrar();
}
//# sourceMappingURL=globalSetup.js.map