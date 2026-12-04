import { sembrarAccesoDemo } from '../../src/modules/acceso/semilla.js';
import { sembrarCatalogoDocenteDemo } from '../../src/modules/catalogo/semilla.js';
const hasherSoporte = {
    hashear: async (clave) => `soporte-no-bcrypt:${clave.length}`,
};
export async function sembrarDemoParaPruebas(pool) {
    await sembrarAccesoDemo(pool, hasherSoporte);
    await sembrarCatalogoDocenteDemo(pool);
}
//# sourceMappingURL=semillaDemo.js.map