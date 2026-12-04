// Exportación CSV con separador ";" (convención es-AR) y protección contra inyección de fórmulas.

export type ColumnaCsv = { clave: string; titulo: string }

const INICIO_PELIGROSO = /^[=+\-@\t\r]/
const REQUIERE_COMILLAS = /[";\r\n]/

export function celdaCsv(valor: unknown): string {
  let texto = valor === null || valor === undefined ? '' : String(valor)
  if (INICIO_PELIGROSO.test(texto)) texto = `'${texto}`
  if (REQUIERE_COMILLAS.test(texto)) return `"${texto.replace(/"/g, '""')}"`
  return texto
}

export function aCsv(columnas: ReadonlyArray<ColumnaCsv>, filas: ReadonlyArray<Record<string, unknown>>): string {
  const encabezado = columnas.map((c) => celdaCsv(c.titulo)).join(';')
  const cuerpo = filas.map((f) => columnas.map((c) => celdaCsv(f[c.clave])).join(';'))
  return [encabezado, ...cuerpo].join('\r\n') + '\r\n'
}
