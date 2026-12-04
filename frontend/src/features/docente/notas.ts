// Notas y actas (G06). Aritmética decimal exacta con BigInt: nunca float para calificaciones.

export type Escala = {
  minimo: number
  maximo: number
  decimales: number
  notaAprobacion: number
}

export type ResultadoCalificacion =
  | { ok: true; valor: string | null }
  | { ok: false; error: string }

export const MOTIVO_MINIMO = 10

const PATRON_NUMERO = /^\d+([.,]\d+)?$/

function factor(decimales: number): bigint {
  return 10n ** BigInt(decimales)
}

// Convierte una calificación canónica ("7.50") a entero escalado (750n).
export function escalar(valor: string, decimales: number): bigint {
  const [entero, decimal = ''] = valor.split('.')
  const frac = decimal.padEnd(decimales, '0')
  return BigInt(entero) * factor(decimales) + BigInt(frac === '' ? '0' : frac)
}

// Vuelve a texto canónico con punto y exactamente `decimales` dígitos.
export function formatearCanonico(escalado: bigint, decimales: number): string {
  const f = factor(decimales)
  const entero = escalado / f
  if (decimales === 0) return entero.toString()
  const frac = (escalado % f).toString().padStart(decimales, '0')
  return `${entero}.${frac}`
}

// Muestra con coma decimal (es-AR).
export function formatearParaMostrar(valorCanonico: string | null): string {
  return valorCanonico === null ? '' : valorCanonico.replace('.', ',')
}

// Acepta "7,5", "7.50", "10" y valida escala, decimales y rango.
export function parsearCalificacion(entrada: string, escala: Escala): ResultadoCalificacion {
  const limpio = entrada.trim()
  if (limpio === '') return { ok: true, valor: null }
  if (!PATRON_NUMERO.test(limpio)) {
    return { ok: false, error: 'Ingresá un número con coma o punto decimal, por ejemplo 7,50.' }
  }
  const [enteroTxt, decTxt = ''] = limpio.replace(',', '.').split('.')
  if (decTxt.length > escala.decimales) {
    return { ok: false, error: `Se admiten hasta ${escala.decimales} decimales.` }
  }
  const escalado = escalar(`${enteroTxt}.${decTxt}`, escala.decimales)
  const min = BigInt(escala.minimo) * factor(escala.decimales)
  const max = BigInt(escala.maximo) * factor(escala.decimales)
  if (escalado < min || escalado > max) {
    return {
      ok: false,
      error: `La calificación debe estar entre ${escala.minimo} y ${escala.maximo}.`,
    }
  }
  return { ok: true, valor: formatearCanonico(escalado, escala.decimales) }
}

export function estaAprobado(valorCanonico: string | null, escala: Escala): boolean | null {
  if (valorCanonico === null) return null
  return escalar(valorCanonico, escala.decimales) >= BigInt(escala.notaAprobacion) * factor(escala.decimales)
}

// Corrección auditada: una nota ya cargada solo cambia con motivo explícito.
export function validarCorreccion(args: {
  anterior: string | null
  nueva: string | null
  motivo: string
}): string[] {
  if (args.anterior === null || args.anterior === args.nueva) return []
  const motivo = args.motivo.trim()
  if (motivo.length < MOTIVO_MINIMO) {
    return [`La corrección requiere un motivo de al menos ${MOTIVO_MINIMO} caracteres.`]
  }
  return []
}

export function resumenActa(
  alumnos: ReadonlyArray<{ calificacion: string | null }>,
  escala: Escala,
): { cargadas: number; pendientes: number; aprobados: number; desaprobados: number } {
  let cargadas = 0
  let aprobados = 0
  let desaprobados = 0
  for (const a of alumnos) {
    const estado = estaAprobado(a.calificacion, escala)
    if (a.calificacion !== null) cargadas++
    if (estado === true) aprobados++
    if (estado === false) desaprobados++
  }
  return { cargadas, pendientes: alumnos.length - cargadas, aprobados, desaprobados }
}
