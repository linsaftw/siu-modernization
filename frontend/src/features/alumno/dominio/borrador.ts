// Borrador local de la preinscripción (G01): autosave en el dispositivo para no perder
// campos ante caída de red o de sesión. El servidor es la fuente de verdad cuando responde.

import { DATOS_VACIOS, type DatosPreinscripcion } from './preinscripcion'

export const CLAVE_BORRADOR = 'campus-demo:alumno:preinscripcion:borrador:v1'

export interface BorradorGuardado {
  version: 1
  guardadoEn: string // ISO
  paso: number
  datos: DatosPreinscripcion
}

export interface AlmacenamientoLike {
  getItem(clave: string): string | null
  setItem(clave: string, valor: string): void
  removeItem(clave: string): void
}

/** Lee el borrador; devuelve null si no hay o está corrupto (nunca lanza). */
export function leerBorrador(almacen: AlmacenamientoLike): BorradorGuardado | null {
  const crudo = almacen.getItem(CLAVE_BORRADOR)
  if (!crudo) return null
  try {
    const parseado: unknown = JSON.parse(crudo)
    if (!esBorrador(parseado)) return null
    return {
      ...parseado,
      datos: { ...DATOS_VACIOS, ...parseado.datos },
    }
  } catch {
    almacen.removeItem(CLAVE_BORRADOR)
    return null
  }
}

export function guardarBorrador(
  almacen: AlmacenamientoLike,
  datos: DatosPreinscripcion,
  paso: number,
  ahora: Date = new Date(),
): BorradorGuardado {
  const borrador: BorradorGuardado = {
    version: 1,
    guardadoEn: ahora.toISOString(),
    paso,
    datos,
  }
  almacen.setItem(CLAVE_BORRADOR, JSON.stringify(borrador))
  return borrador
}

export function descartarBorrador(almacen: AlmacenamientoLike): void {
  almacen.removeItem(CLAVE_BORRADOR)
}

function esBorrador(valor: unknown): valor is BorradorGuardado {
  if (typeof valor !== 'object' || valor === null) return false
  const b = valor as Record<string, unknown>
  return (
    b.version === 1 &&
    typeof b.guardadoEn === 'string' &&
    typeof b.paso === 'number' &&
    typeof b.datos === 'object' &&
    b.datos !== null
  )
}

/** Clave de idempotencia estable por intento de envío: se reutiliza si el envío se reintenta. */
export const CLAVE_IDEMPOTENCIA = 'campus-demo:alumno:idempotencia:v1'

export function obtenerClaveIdempotencia(
  almacenSesion: AlmacenamientoLike,
  generar: () => string = () => crypto.randomUUID(),
): string {
  const existente = almacenSesion.getItem(CLAVE_IDEMPOTENCIA)
  if (existente) return existente
  const nueva = generar()
  almacenSesion.setItem(CLAVE_IDEMPOTENCIA, nueva)
  return nueva
}

export function liberarClaveIdempotencia(almacenSesion: AlmacenamientoLike): void {
  almacenSesion.removeItem(CLAVE_IDEMPOTENCIA)
}
