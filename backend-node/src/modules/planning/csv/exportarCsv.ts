const PREFIJOS_PELIGROSOS = /^[=+\-@\t\r]/;

/**
 * Escapa una celda para CSV: neutraliza formulas (CSV injection) anteponiendo
 * apostrofo, y encierra entre comillas si hay separador, comilla o salto de linea.
 */
export function escaparCelda(valor: string | number | null): string {
  if (valor === null) return '';
  let texto = String(valor);
  if (PREFIJOS_PELIGROSOS.test(texto)) texto = `'${texto}`;
  if (/[",\r\n]/.test(texto)) texto = `"${texto.replace(/"/g, '""')}"`;
  return texto;
}

/** Serializa filas a CSV con cabecera y fin de linea LF. */
export function exportarCsv(cabecera: readonly string[], filas: readonly (readonly (string | number | null)[])[]): string {
  const lineas = [cabecera.map(escaparCelda).join(',')];
  for (const fila of filas) lineas.push(fila.map(escaparCelda).join(','));
  return `${lineas.join('\n')}\n`;
}
