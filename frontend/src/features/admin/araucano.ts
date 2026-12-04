// Araucano (A01): validación de la salida por período antes de descargarla.
// Formato real que emite AraucanoExportService del backend (layout PROVISIONAL-V0, sin verificar contra el
// manual oficial de SIU-Araucano; ver docs/swarm/araucano-requests.md, gap G1):
// - separador "|" (no ";"), fin de línea CRLF, codificación UTF-8 por defecto;
// - sin fila de encabezado: todas las líneas son registros;
// - archivo 1 (oferta académica): 8 columnas, en el orden de ArchivoAraucano.OFERTA.

export const ARAUCANO_LAYOUT = 'PROVISIONAL-V0'
export const ARAUCANO_SEPARADOR = '|'

// Columnas del archivo 1 en el orden que escribe el backend. La clave del registro es la primera.
export const ARAUCANO_COLUMNAS = [
  'alumno_id',
  'codigo_titulo',
  'anio_ingreso',
  'fecha_egreso',
  'forma_ingreso',
  'unidad_academica',
  'dependencia_ingreso',
  'dependencia_egreso',
]

export const PATRON_PERIODO = /^\d{4}-(1|2|V)$/

export function clavePeriodo(periodo: string): string | null {
  return PATRON_PERIODO.test(periodo) ? null : 'El período debe tener la forma AAAA-1, AAAA-2 o AAAA-V.'
}

// Clave de idempotencia: repetir la misma exportación devuelve el mismo resultado.
export function claveIdempotencia(institucion: string, periodo: string): string {
  return `araucano:${institucion}:${periodo}`
}

export type ErrorSalida = { linea: number; mensaje: string }

export type ConteoFilas = { validas: number; rechazadas: number }

// Quita el BOM y separa en líneas no vacías (CRLF o LF).
function lineasDe(texto: string): string[] {
  return texto.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.length > 0)
}

// Separa los registros en validos y rechazados, con el mismo criterio que validarSalida:
// largo de columnas, clave presente y clave no repetida. No hay encabezado: cada línea es un registro.
export function contarFilas(texto: string, columnasEsperadas: ReadonlyArray<string>): ConteoFilas {
  const vistos = new Set<string>()
  let validas = 0
  let rechazadas = 0
  for (const linea of lineasDe(texto)) {
    const celdas = linea.split(ARAUCANO_SEPARADOR)
    if (celdas.length !== columnasEsperadas.length || celdas[0].trim() === '' || vistos.has(celdas[0])) {
      rechazadas++
      continue
    }
    vistos.add(celdas[0])
    validas++
  }
  return { validas, rechazadas }
}

// SHA-256 (hex) de los bytes UTF-8 del archivo exacto. Devuelve null si el navegador no expone crypto.subtle
// (contexto no seguro): la pantalla lo muestra como no disponible en vez de inventar un valor.
export async function sha256Hex(texto: string): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('')
}

export type ResultadoValidacion = {
  filas: number
  columnas: number
  errores: ErrorSalida[]
  duplicados: string[]
  valido: boolean
}

// Valida el texto de un archivo A01 (separador "|", sin encabezado) contra el largo de columnas esperado.
// La clave del registro es la primera columna.
export function validarSalida(texto: string, columnasEsperadas: ReadonlyArray<string>): ResultadoValidacion {
  const errores: ErrorSalida[] = []
  if (texto.includes('�')) {
    errores.push({ linea: 0, mensaje: 'Caracteres no válidos: la salida debe estar en UTF-8.' })
  }
  const lineas = lineasDe(texto)
  if (lineas.length === 0) {
    return { filas: 0, columnas: 0, errores: [{ linea: 1, mensaje: 'La salida está vacía.' }], duplicados: [], valido: false }
  }

  const vistos = new Set<string>()
  const duplicados = new Set<string>()
  lineas.forEach((linea, i) => {
    const celdas = linea.split(ARAUCANO_SEPARADOR)
    const numero = i + 1
    if (celdas.length !== columnasEsperadas.length) {
      errores.push({ linea: numero, mensaje: `Se esperaban ${columnasEsperadas.length} columnas separadas por "${ARAUCANO_SEPARADOR}" y hay ${celdas.length}.` })
      return
    }
    if (celdas[0].trim() === '') {
      errores.push({ linea: numero, mensaje: 'Falta la clave del registro.' })
      return
    }
    if (vistos.has(celdas[0])) duplicados.add(celdas[0])
    vistos.add(celdas[0])
  })

  return {
    filas: lineas.length,
    columnas: columnasEsperadas.length,
    errores,
    duplicados: [...duplicados],
    valido: errores.length === 0 && duplicados.size === 0,
  }
}
