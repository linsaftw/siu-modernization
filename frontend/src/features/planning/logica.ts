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
}

const CABECERA = ['cohorte', 'estudiante', 'retenido']

/** Parser CSV minimo: separador coma o punto y coma, sin comillas embebidas. */
export function parsearCohorteCSV(texto: string): ResultadoCSV {
  const lineas = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '')
  const errores: string[] = []
  if (lineas.length === 0) return { filas: [], errores: ['El archivo esta vacio.'] }

  const sep = lineas[0]!.includes(';') ? ';' : ','
  const cabecera = lineas[0]!.split(sep).map((c) => c.trim().toLowerCase())
  const faltantes = CABECERA.filter((c) => !cabecera.includes(c))
  if (faltantes.length > 0) {
    return { filas: [], errores: [`Faltan columnas: ${faltantes.join(', ')}.`] }
  }
  const idx = {
    cohorte: cabecera.indexOf('cohorte'),
    estudiante: cabecera.indexOf('estudiante'),
    retenido: cabecera.indexOf('retenido'),
  }

  const filas: FilaCohorte[] = []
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
    filas.push({ cohorte, estudiante, retenido: r as FilaCohorte['retenido'] })
  })
  return { filas, errores }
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
}

/** CSV de exportacion del informe. Campos entre comillas dobles; comillas escapadas. */
export function informeACSV(metricas: MetricaInforme[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
  const filas = [['metrica', 'valor', 'estado', 'fuente', 'regla'].map(esc).join(',')]
  for (const m of metricas) {
    filas.push(
      [m.nombre, m.valor, m.estado, m.linaje.fuente, m.linaje.regla].map(esc).join(','),
    )
  }
  return filas.join('\n') + '\n'
}
