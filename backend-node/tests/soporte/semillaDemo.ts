/**
 * Semilla demo para las pruebas *.db.test.ts que dependen de cuentas y catalogo demo
 * (port de la combinacion SemillaAccesoDemo + CatalogoSeeder del Java).
 * Se llama sobre la base aislada del run (dbAislada.ts). Idempotente.
 * Hash de clave falso: las pruebas de notas no hacen login, solo necesitan las filas.
 */
import type { Pool } from 'pg';
import { sembrarAccesoDemo } from '../../src/modules/acceso/semilla.js';
import type { HasherClaves } from '../../src/modules/acceso/recuperacion.js';
import { sembrarCatalogoDocenteDemo } from '../../src/modules/catalogo/semilla.js';

const hasherSoporte: HasherClaves = {
  hashear: async (clave: string) => `soporte-no-bcrypt:${clave.length}`,
};

export async function sembrarDemoParaPruebas(pool: Pool): Promise<void> {
  await sembrarAccesoDemo(pool, hasherSoporte);
  await sembrarCatalogoDocenteDemo(pool);
}
