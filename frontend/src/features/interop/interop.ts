// Interoperabilidad (W01). Cliente de /api/demo/v1/interop/* y validaciones de los formularios.
// Los datos son sintéticos; el backend rechaza cualquier fuente que no esté declarada.

import { pedir } from '../docente/api'
import { porcentajeDecimal } from '../admin/tablero'

export type FuenteDto = { codigo: string; tipos: string[]; conectorReal: string }

export type LoteResumen = {
  id: number
  fuente: string
  institucion: string
  periodo: number
  origenSintetico: boolean
  hashContenido: string
  totalRegistros: number
  aceptados: number
  duplicados: number
  quarantine: number
  reprocesos: number
}

export type LoteRespuesta = { yaRecibido: boolean; lote: LoteResumen }

export type RegistroCuarentena = {
  id: number
  linea: number
  tipo: string
  motivo: string
  campos: Record<string, string>
}

export type ResultadoReproceso = { loteId: number; registrosReprocesados: number; lote: LoteResumen }

export type LinajeItem = { registroId: number; loteId: number; fuente: string; linea: number; rol: string }

export type EntidadResumen = {
  id: number
  tipo: string
  institucion: string
  periodo: number
  claveCanonica: string
  primerLoteId: number
  linaje: LinajeItem[]
}

export type CeldaAgregada = { clave: string; valor: number | null; suprimido: boolean }

export type CalidadFuente = {
  fuente: string
  totalRegistros: number
  aceptados: number
  duplicados: number
  quarantine: number
}

export type Agregado = {
  institucion: string
  periodo: number
  minimoGrupo: number
  entidadesPorTipo: CeldaAgregada[]
  entidadesPorFuenteYTipo: CeldaAgregada[]
  actividadesPorResultado: CeldaAgregada[]
  calidadPorFuente: CalidadFuente[]
}

export const RUTA_INTEROP = '/interop'

export const listarFuentes = () => pedir<FuenteDto[]>(`${RUTA_INTEROP}/fuentes`)
export const generarLoteSintetico = (cuerpo: {
  fuente: string
  institucion: string
  periodo: number
  cantidad: number
  semilla?: number
}) => pedir<LoteRespuesta>(`${RUTA_INTEROP}/lotes/sinteticos`, { metodo: 'POST', cuerpo })
export const leerLote = (id: number) => pedir<LoteResumen>(`${RUTA_INTEROP}/lotes/${id}`)
export const leerCuarentena = (id: number) => pedir<RegistroCuarentena[]>(`${RUTA_INTEROP}/lotes/${id}/quarantine`)
export const reprocesarLote = (id: number) =>
  pedir<ResultadoReproceso>(`${RUTA_INTEROP}/lotes/${id}/replay`, { metodo: 'POST' })
export const leerLinaje = (id: number) => pedir<EntidadResumen>(`${RUTA_INTEROP}/entidades/${id}/linaje`)
export const leerAgregados = (institucion: string, periodo: number) => {
  const params = new URLSearchParams({ institucion, periodo: String(periodo) })
  return pedir<Agregado>(`${RUTA_INTEROP}/agregados?${params.toString()}`)
}

// ---- Validaciones (espejo de las restricciones del backend; el servidor es la autoridad). ----

const PATRON_INSTITUCION = /^[0-9]{4,8}$/

export function validarInstitucion(valor: string): string | null {
  return PATRON_INSTITUCION.test(valor.trim()) ? null : 'La institución es un código numérico de 4 a 8 dígitos.'
}

function enteroEnRango(valor: string, minimo: number, maximo: number): number | null {
  if (!/^\d+$/.test(valor.trim())) return null
  const n = Number(valor.trim())
  return n >= minimo && n <= maximo ? n : null
}

export function validarPeriodo(valor: string): string | null {
  return enteroEnRango(valor, 2000, 2100) === null ? 'El período es un año entre 2000 y 2100.' : null
}

export function validarCantidad(valor: string): string | null {
  return enteroEnRango(valor, 1, 5000) === null ? 'La cantidad es un número entre 1 y 5000.' : null
}

export function validarSemilla(valor: string): string | null {
  if (valor.trim() === '') return null
  // Hasta 15 dígitos: queda dentro del rango exacto de un number de JavaScript.
  return /^-?\d{1,15}$/.test(valor.trim()) ? null : 'La semilla es un entero opcional de hasta 15 dígitos.'
}

export function aEntero(valor: string): number {
  return Number(valor.trim())
}

// Porcentaje de un conteo sobre el total de un lote, con coma decimal; "0,0" si no hay registros.
export function porcentajeDelTotal(parte: number, total: number): string {
  return porcentajeDecimal(parte, total)
}

// Cuenta la cuarentena por motivo, de mayor a menor.
export function cuarentenaPorMotivo(registros: ReadonlyArray<RegistroCuarentena>): Array<{ motivo: string; cantidad: number }> {
  const conteo = new Map<string, number>()
  for (const r of registros) conteo.set(r.motivo, (conteo.get(r.motivo) ?? 0) + 1)
  return [...conteo.entries()]
    .map(([motivo, cantidad]) => ({ motivo, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad || a.motivo.localeCompare(b.motivo))
}

// Texto para una celda agregada: las suprimidas no muestran valor (protección de grupos pequeños).
export function textoCelda(celda: CeldaAgregada, minimo: number): string {
  if (celda.suprimido || celda.valor === null) return `menos de ${minimo}`
  return String(celda.valor)
}
