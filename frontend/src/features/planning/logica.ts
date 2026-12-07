// Logica pura de la pantalla de planificacion. Sin red ni DOM: testeable con Vitest.
// Datos sinteticos. Cada metrica lleva su linaje y un estado explicito (OK, PARCIAL, UNKNOWN).

export type EstadoMetrica = 'OK' | 'PARCIAL' | 'UNKNOWN'

export interface FilaCohorte {
  cohorte: string
  estudiante: string
  /** 'SI' | 'NO' | '' (vacio = sin dato). */
  retenido: 'SI' | 'NO' | ''
}

export interface ResultadoCSV {
  filas: FilaCohorte[]
  errores: string[]
  /** Filas duplicadas idénticas descartadas (idempotencia, como en el importador del backend). */
  duplicados: number
}

export interface Retencion {
  retenidos: number
  conocidos: number
  desconocidos: number
  /** Porcentaje 0-100 con 1 decimal; null si no hay datos conocidos. */
  porcentaje: number | null
  estado: EstadoMetrica
  /** Forma legible tipo "72/100" usando los conocidos como denominador. */
  fraccion: string
}

export interface Linaje {
  metrica: string
  fuente: string
  regla: string
  /** Fecha de la fuente y tolerancia en días, para exponer el estado stale del corte (dato sintético). */
  fechaFuente?: string
  staleAfterDays?: number
}

const CABECERA = ['cohorte', 'estudiante', 'retenido']

/** Parser CSV minimo: separador coma o punto y coma, sin comillas embebidas. */
export function parsearCohorteCSV(texto: string): ResultadoCSV {
  const lineas = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '')
  const errores: string[] = []
  if (lineas.length === 0) return { filas: [], errores: ['El archivo esta vacio.'], duplicados: 0 }

  const sep = lineas[0]!.includes(';') ? ';' : ','
  const cabecera = lineas[0]!.split(sep).map((c) => c.trim().toLowerCase())
  const faltantes = CABECERA.filter((c) => !cabecera.includes(c))
  if (faltantes.length > 0) {
    return { filas: [], errores: [`Faltan columnas: ${faltantes.join(', ')}.`], duplicados: 0 }
  }
  const idx = {
    cohorte: cabecera.indexOf('cohorte'),
    estudiante: cabecera.indexOf('estudiante'),
    retenido: cabecera.indexOf('retenido'),
  }

  const filas: FilaCohorte[] = []
  const vistos = new Map<string, FilaCohorte['retenido']>()
  let duplicados = 0
  lineas.slice(1).forEach((linea, i) => {
    const celdas = linea.split(sep).map((c) => c.trim())
    const numero = i + 2
    const cohorte = celdas[idx.cohorte] ?? ''
    const estudiante = celdas[idx.estudiante] ?? ''
    const r = (celdas[idx.retenido] ?? '').toUpperCase()
    if (cohorte === '' || estudiante === '') {
      errores.push(`Linea ${numero}: cohorte o estudiante vacio.`)
      return
    }
    if (r !== '' && r !== 'SI' && r !== 'NO') {
      errores.push(`Linea ${numero}: valor de retenido no reconocido (use SI, NO o vacio).`)
      return
    }
    const clave = `${cohorte}\u0000${estudiante}`
    const previo = vistos.get(clave)
    if (previo !== undefined) {
      if (previo === r) duplicados += 1
      else errores.push(`Linea ${numero}: estudiante duplicado con retenido distinto.`)
      return
    }
    vistos.set(clave, r as FilaCohorte['retenido'])
    filas.push({ cohorte, estudiante, retenido: r as FilaCohorte['retenido'] })
  })
  return { filas, errores, duplicados }
}

/**
 * Retencion de la cohorte. Las filas sin dato (vacio) NO cuentan como retenidas ni como
 * no retenidas: quedan como desconocidas. Si no hay ningun dato conocido, la metrica es UNKNOWN.
 */
export function calcularRetencion(filas: FilaCohorte[]): Retencion {
  const retenidos = filas.filter((f) => f.retenido === 'SI').length
  const conocidos = filas.filter((f) => f.retenido !== '').length
  const desconocidos = filas.length - conocidos
  if (conocidos === 0) {
    return { retenidos: 0, conocidos: 0, desconocidos, porcentaje: null, estado: 'UNKNOWN', fraccion: 'sin datos' }
  }
  const porcentaje = Math.round((retenidos / conocidos) * 1000) / 10
  return {
    retenidos,
    conocidos,
    desconocidos,
    porcentaje,
    estado: desconocidos > 0 ? 'PARCIAL' : 'OK',
    fraccion: `${retenidos}/${conocidos}`,
  }
}

export interface TiempoNeto {
  baseline: number
  actual: number
  retrabajo: number
  /** Tiempo neto = tiempo real menos retrabajo, en minutos. */
  neto: number
  /** Ahorro frente a la linea base; negativo si empeoro. */
  ahorro: number
  /** Ahorro como porcentaje de la linea base; null si la base es 0. */
  ahorroPct: number | null
}

export function medirTiempoNeto(baseline: number, actual: number, retrabajo: number): TiempoNeto {
  const valores = [baseline, actual, retrabajo]
  if (valores.some((v) => !Number.isFinite(v) || v < 0)) {
    throw new RangeError('Los minutos deben ser numeros finitos >= 0.')
  }
  if (retrabajo > actual) {
    throw new RangeError('El retrabajo no puede superar el tiempo real.')
  }
  const neto = actual - retrabajo
  const ahorro = baseline - neto
  return {
    baseline,
    actual,
    retrabajo,
    neto,
    ahorro,
    ahorroPct: baseline === 0 ? null : Math.round((ahorro / baseline) * 1000) / 10,
  }
}

export interface MetricaInforme {
  nombre: string
  valor: string
  estado: EstadoMetrica
  linaje: Linaje
  /** Tamaño del grupo; si es menor que k el valor se suprime también en el export. */
  n?: number
}

/** Umbral del backend (informes/supresion.ts): grupos con n < 5 no se publican. */
export const K_SUPRESION = 5

export interface GrupoIndicador {
  etiqueta: string
  n: number
}

export interface CeldaPublicada {
  etiqueta: string
  /** null = suprimida (primaria o complementaria). */
  n: number | null
  motivo: 'PUBLICADA' | 'PRIMARIA' | 'COMPLEMENTARIA'
}

/** Espejo de informes/supresion.ts: suprime n<k y, si solo hay una supresión, la publicada menor. */
export function suprimirCeldas(celdas: readonly GrupoIndicador[], k: number = K_SUPRESION): CeldaPublicada[] {
  const primaria = celdas.map((c) => c.n < k)
  const resultado = celdas.map((c, i): CeldaPublicada => primaria[i]
    ? { etiqueta: c.etiqueta, n: null, motivo: 'PRIMARIA' }
    : { etiqueta: c.etiqueta, n: c.n, motivo: 'PUBLICADA' })
  if (primaria.filter(Boolean).length === 1) {
    let mejor = -1
    resultado.forEach((c, i) => {
      if (c.n !== null && (mejor === -1 || c.n < (resultado[mejor]?.n ?? Infinity))) mejor = i
    })
    if (mejor >= 0 && (resultado[mejor]?.n ?? 0) > k) {
      resultado[mejor] = { etiqueta: resultado[mejor]!.etiqueta, n: null, motivo: 'COMPLEMENTARIA' }
    }
  }
  return resultado
}

/** Espejo de informes/filtros.ts: filtra por etiqueta y suprime sobre el grupo filtrado. */
export function filtrarIndicadores(
  filtros: Readonly<Record<string, string>>,
  grupos: readonly GrupoIndicador[],
  k: number = K_SUPRESION,
): CeldaPublicada[] {
  const valores = new Set(Object.values(filtros).filter((v) => v.length > 0))
  const seleccion = valores.size === 0 ? grupos : grupos.filter((g) => valores.has(g.etiqueta))
  return suprimirCeldas(seleccion, k)
}

/** Espejo de informes/render.ts: ningún dato del informe puede abrir etiquetas HTML. */
const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

export function escaparHtml(valor: string): string {
  return valor.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c)
}

/** Espejo de csv/cohorteVista.ts: obsoleto si el corte supera la fecha de la fuente en stale_after_days. */
export function esObsoleto(asOf: string, fechaFuente: string, staleAfterDays: number): boolean {
  const DIA_MS = 86_400_000
  return (Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${fechaFuente}T00:00:00Z`)) / DIA_MS > staleAfterDays
}

/** SHA-256 del CSV exportado, calculado en el navegador con Web Crypto. */
export async function hashCSV(texto: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** CSV de exportacion del informe. Campos entre comillas dobles; comillas escapadas y k<5 suprimido. */
export function informeACSV(metricas: MetricaInforme[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
  const filas = [['metrica', 'valor', 'estado', 'fuente', 'regla'].map(esc).join(',')]
  for (const m of metricas) {
    const valor = m.n !== undefined && m.n < K_SUPRESION ? 'SUPRIMIDO (k<5)' : m.valor
    filas.push(
      [m.nombre, valor, m.estado, m.linaje.fuente, m.linaje.regla].map(esc).join(','),
    )
  }
  return filas.join('\n') + '\n'
}
