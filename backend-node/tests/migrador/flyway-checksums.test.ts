import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { flywayChecksum } from '../../src/platform/db/migrador/index.js';

// Checksums que Flyway registro en flyway_schema_history de la base del oraculo Java (siu_diff_java).
const FLYWAY_REAL: ReadonlyArray<readonly [string, number]> = [
  ['V100__acceso_esquema.sql', 1162965625],
  ['V200__catalogo_curriculas.sql', -2067042002],
  ['V201__catalogo_correlatividades.sql', 75344385],
  ['V202__catalogo_oferta.sql', -1352669766],
  ['V203__catalogo_certificados.sql', -1134898951],
  ['V204__catalogo_comision_docente.sql', 1160415106],
  ['V300__preinscripcion_borrador.sql', 1231842366],
  ['V400__inscripcion_esquema.sql', 1022064412],
  ['V401__inscripcion_auditoria_inmutable.sql', 1301274309],
  ['V402__inscripcion_carrera_recibo_numero.sql', -468013039],
  ['V500__notas_actas.sql', 1119689910],
  ['V600__araucano_catalogos_exportacion.sql', 1188251958],
  ['V601__araucano_tenant_sesion.sql', 292917985],
  ['V602__araucano_catalogos_tenant.sql', 1849388738],
  ['V700__interop_base.sql', 999915222],
  ['V800__tablero_schema.sql', 971301273],
  ['V900__simulador_esquema.sql', 247774039],
  ['V1000__pagos_sandbox_esquema.sql', 1625624902],
  ['V1001__pagos_cuentas_contables.sql', -1526324290],
  ['V1100__tickets_pipeline.sql', -125790958],
];

describe('flywayChecksum', () => {
  it.each(FLYWAY_REAL)('%s coincide con el checksum real de Flyway', (script, esperado) => {
    const sql = readFileSync(join(import.meta.dirname, '../../db/canonico', script), 'utf8');
    expect(flywayChecksum(sql)).toBe(esperado);
  });
});
