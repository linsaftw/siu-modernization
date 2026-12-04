// Notas como decimal exacto en cadena (el backend serializa BigDecimal como string).
// Nunca se usa Number para cálculos de nota: sólo para ordenar, si hiciera falta.

export interface EscalaNotas {
  minimo: string // p. ej. "1"
  maximo: string // p. ej. "10"
  decimales: number // escala institucional, p. ej. 2
  aprobacion: string // nota mínima para aprobar, p. ej. "4"
}

export const ESCALA_DEMO: EscalaNotas = { minimo: '1', maximo: '10', decimales: 2, aprobacion: '4' }

export type ResultadoParseo = { ok: true; valor: string } | { ok: false; mensaje: string }

/** Convierte "7,5", "7.50" o "10" en decimal canónico con punto y escala fija. */
export function parsearNota(entrada: string, escala: EscalaNotas = ESCALA_DEMO): ResultadoParseo {
  const limpio = entrada.trim().replace(/\s/g, '')
  if (!limpio) return { ok: false, mensaje: 'Ingresá una nota.' }
  if (!/^\d{1,2}([.,]\d+)?$/.test(limpio)) {
    return { ok: false, mensaje: 'La nota debe ser un número, con coma o punto para los decimales.' }
  }
  const [entero, fraccion = ''] = limpio.replace(',', '.').split('.')
  if (fraccion.length > escala.decimales) {
    return {
      ok: false,
      mensaje: `La nota admite hasta ${escala.decimales} decimales.`,
    }
  }
  const valor = `${entero}.${fraccion.padEnd(escala.decimales, '0')}`
  if (comparar(valor, escala.minimo) < 0 || comparar(valor, escala.maximo) > 0) {
    return {
      ok: false,
      mensaje: `La nota debe estar entre ${formatearNota(escala.minimo, escala)} y ${formatearNota(escala.maximo, escala)}.`,
    }
  }
  return { ok: true, valor }
}

/** Compara dos decimales en cadena sin pasar por punto flotante. Devuelve -1, 0 o 1. */
export function comparar(a: string, b: string): number {
  const [ea, fa = ''] = a.split('.')
  const [eb, fb = ''] = b.split('.')
  const enteroA = BigInt(ea)
  const enteroB = BigInt(eb)
  if (enteroA !== enteroB) return enteroA < enteroB ? -1 : 1
  const largo = Math.max(fa.length, fb.length)
  const pa = fa.padEnd(largo, '0')
  const pb = fb.padEnd(largo, '0')
  if (pa === pb) return 0
  return pa < pb ? -1 : 1
}

/** Formato argentino: coma decimal y escala institucional. "7.5" con escala 2 => "7,50". */
export function formatearNota(valor: string, escala: EscalaNotas = ESCALA_DEMO): string {
  const [entero, fraccion = ''] = valor.split('.')
  if (escala.decimales === 0) return entero
  return `${entero},${fraccion.padEnd(escala.decimales, '0').slice(0, escala.decimales)}`
}

export function esAprobada(valor: string, escala: EscalaNotas = ESCALA_DEMO): boolean {
  return comparar(valor, escala.aprobacion) >= 0
}

export interface RegistroNota {
  espacio: string
  codigo: string
  nombre: string
  periodo: string
  nota: string | null // null = sin calificar
  condicion: 'APROBADA' | 'REPROBADA' | 'REGULAR' | 'PENDIENTE' | 'AUSENTE'
  fecha: string // AAAA-MM-DD
}

export const ETIQUETA_CONDICION: Record<RegistroNota['condicion'], string> = {
  APROBADA: 'Aprobada',
  REPROBADA: 'Reprobada',
  REGULAR: 'Regular',
  PENDIENTE: 'Pendiente',
  AUSENTE: 'Ausente',
}
