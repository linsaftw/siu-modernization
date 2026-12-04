// Araucano (A01): validación de la salida por período antes de descargarla/entregarla.

// Columnas provisionales: confirmar contra el formato oficial documentado (ver docs/swarm/ui-docente-admin-requests.md).
export const ARAUCANO_COLUMNAS = ['clave', 'titulo', 'cantidad']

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

// Separa las filas de datos en validas y rechazadas, con el mismo criterio que validarSalida:
// largo de columnas, clave presente y clave no repetida. El encabezado no cuenta.
export function contarFilas(texto: string, columnasEsperadas: ReadonlyArray<string>): ConteoFilas {
  const lineas = texto.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.length > 0)
  const vistos = new Set<string>()
  let validas = 0
  let rechazadas = 0
  for (const linea of lineas.slice(1)) {
    const celdas = linea.split(';')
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

// Valida texto CSV (separador ";") contra el encabezado esperado.
// La clave del registro es la primera columna.
export function validarSalida(texto: string, columnasEsperadas: ReadonlyArray<string>): ResultadoValidacion {
  const errores: ErrorSalida[] = []
  if (texto.includes('�')) {
    errores.push({ linea: 0, mensaje: 'Caracteres no válidos: la salida debe estar en UTF-8.' })
  }
  const lineas = texto.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.length > 0)
  if (lineas.length === 0) {
    return { filas: 0, columnas: 0, errores: [{ linea: 1, mensaje: 'La salida está vacía.' }], duplicados: [], valido: false }
  }
  const encabezado = lineas[0].split(';')
  if (encabezado.join(';') !== columnasEsperadas.join(';')) {
    errores.push({
      linea: 1,
      mensaje: `Encabezado inesperado. Se esperaba: ${columnasEsperadas.join(';')}.`,
    })
  }

  const vistos = new Set<string>()
  const duplicados = new Set<string>()
  for (let i = 1; i < lineas.length; i++) {
    const celdas = lineas[i].split(';')
    const numero = i + 1
    if (celdas.length !== columnasEsperadas.length) {
      errores.push({ linea: numero, mensaje: `Se esperaban ${columnasEsperadas.length} columnas y hay ${celdas.length}.` })
      continue
    }
    if (celdas[0].trim() === '') {
      errores.push({ linea: numero, mensaje: 'Falta la clave del registro.' })
      continue
    }
    if (vistos.has(celdas[0])) duplicados.add(celdas[0])
    vistos.add(celdas[0])
  }

  return {
    filas: lineas.length - 1,
    columnas: columnasEsperadas.length,
    errores,
    duplicados: [...duplicados],
    valido: errores.length === 0 && duplicados.size === 0,
  }
}
