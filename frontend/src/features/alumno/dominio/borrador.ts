// Referencia local del borrador de preinscripción (G01). NO guarda PII (documento, nacimiento,
// correo, etc.): solo id de borrador, paso y marca de tiempo. Los datos se recuperan siempre
// desde la API (/api/demo/v1/preinscripcion/borradores) con sesión iniciada.

export const CLAVE_BORRADOR = 'campus-demo:alumno:preinscripcion:referencia:v2'
/** Clave de la versión 1, que guardaba datos personales en localStorage. Se purga siempre. */
export const CLAVE_BORRADOR_LEGADO = 'campus-demo:alumno:preinscripcion:borrador:v1'

export interface BorradorGuardado {
  version: 2
  guardadoEn: string // ISO
  paso: number
  borradorId: string | null
}

export interface AlmacenamientoLike {
  getItem(clave: string): string | null
  setItem(clave: string, valor: string): void
  removeItem(clave: string): void
}

/** Lee la referencia; devuelve null si no hay o está corrupta (nunca lanza). Purga la clave legado con PII. */
export function leerBorrador(almacen: AlmacenamientoLike): BorradorGuardado | null {
  almacen.removeItem(CLAVE_BORRADOR_LEGADO)
  const crudo = almacen.getItem(CLAVE_BORRADOR)
  if (!crudo) return null
  try {
    const parseado: unknown = JSON.parse(crudo)
    if (!esBorrador(parseado)) {
      almacen.removeItem(CLAVE_BORRADOR)
      return null
    }
    return parseado
  } catch {
    almacen.removeItem(CLAVE_BORRADOR)
    return null
  }
}

export function guardarBorrador(
  almacen: AlmacenamientoLike,
  paso: number,
  borradorId: string | null,
  ahora: Date = new Date(),
): BorradorGuardado {
  const referencia: BorradorGuardado = {
    version: 2,
    guardadoEn: ahora.toISOString(),
    paso,
    borradorId,
  }
  almacen.setItem(CLAVE_BORRADOR, JSON.stringify(referencia))
  return referencia
}

export function descartarBorrador(almacen: AlmacenamientoLike): void {
  almacen.removeItem(CLAVE_BORRADOR)
  almacen.removeItem(CLAVE_BORRADOR_LEGADO)
}

function esBorrador(valor: unknown): valor is BorradorGuardado {
  if (typeof valor !== 'object' || valor === null) return false
  const b = valor as Record<string, unknown>
  return (
    b.version === 2 &&
    typeof b.guardadoEn === 'string' &&
    typeof b.paso === 'number' &&
    (b.borradorId === null || typeof b.borradorId === 'string') &&
    !('datos' in b)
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
