// Cliente HTTP del módulo alumno. Namespace propio: /api/demo/v1/alumno/...
// Nunca usar /rest/v1 ni /rest/v2 (namespace legacy). Contrato pendiente en
// docs/swarm/ui-alumno-requests.md: los tipos de aquí son el supuesto de la UI.

import type { DatosPreinscripcion } from '../dominio/preinscripcion'
import type { RegistroNota } from '../dominio/notas'
import { cabeceraCsrf } from '../../acceso/csrf'

export const BASE_API = '/api/demo/v1/alumno'

export class ErrorApi extends Error {
  readonly estado: number
  readonly codigo: string
  readonly reintentarEn?: number // segundos, si el servidor lo informa (429)

  constructor(estado: number, codigo: string, mensaje: string, reintentarEn?: number) {
    super(mensaje)
    this.name = 'ErrorApi'
    this.estado = estado
    this.codigo = codigo
    this.reintentarEn = reintentarEn
  }
}

export interface OpcionCarrera {
  id: string
  nombre: string
  sedes: string[]
}

export interface Recibo {
  numero: string
  emitidoEn: string
  carrera: string
  sede: string
  estado: 'RECIBIDA' | 'EN_REVISION'
}

export interface Comision {
  id: string
  materia: string
  codigoMateria: string
  turno: string
  cupoDisponible: number
  requisitos: string[]
  cumpleRequisitos: boolean
}

export type EstadoInscripcion = 'CONFIRMADA' | 'EN_ESPERA' | 'CANCELADA'

export interface InscripcionAlumno {
  id: string
  materia: string
  comision: string
  estado: EstadoInscripcion
  fechaEstado: string
  puedeCancelar: boolean
  reciboNumero?: string
}

interface OpcionesPeticion {
  metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  cuerpo?: unknown
  idempotencia?: string
  signal?: AbortSignal
}

async function peticion<T>(ruta: string, opciones: OpcionesPeticion = {}): Promise<T> {
  const cabeceras: Record<string, string> = { Accept: 'application/json' }
  if (opciones.cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json'
  if (opciones.idempotencia) cabeceras['Idempotency-Key'] = opciones.idempotencia
  if ((opciones.metodo ?? 'GET') !== 'GET') Object.assign(cabeceras, await cabeceraCsrf())

  let respuesta: Response
  try {
    respuesta = await fetch(`${BASE_API}${ruta}`, {
      method: opciones.metodo ?? 'GET',
      headers: cabeceras,
      body: opciones.cuerpo !== undefined ? JSON.stringify(opciones.cuerpo) : undefined,
      credentials: 'same-origin',
      signal: opciones.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ErrorApi(0, 'SIN_CONEXION', 'No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.')
  }

  if (respuesta.status === 204) return undefined as T

  let cuerpo: unknown = null
  try {
    cuerpo = await respuesta.json()
  } catch {
    cuerpo = null
  }

  if (!respuesta.ok) {
    const info = (cuerpo ?? {}) as { codigo?: string; mensaje?: string; reintentarEn?: number }
    const retry = respuesta.headers.get('Retry-After')
    throw new ErrorApi(
      respuesta.status,
      info.codigo ?? `HTTP_${respuesta.status}`,
      info.mensaje ?? mensajeGenerico(respuesta.status),
      info.reintentarEn ?? (retry ? Number(retry) : undefined),
    )
  }
  return cuerpo as T
}

export function mensajeGenerico(estado: number): string {
  if (estado === 401) return 'Tu sesión venció. Volvé a ingresar para seguir.'
  if (estado === 403) return 'No tenés permiso para realizar esta acción.'
  if (estado === 404) return 'No encontramos lo que buscás.'
  if (estado === 409) return 'Esta acción ya se registró o entró en conflicto con otra. Revisá el estado actual.'
  if (estado === 429) return 'Hiciste demasiados intentos. Esperá un momento antes de volver a probar.'
  if (estado >= 500) return 'Hubo un problema de nuestro lado. Probá de nuevo en unos minutos.'
  return 'No pudimos completar la acción. Intentá de nuevo.'
}

export const apiPreinscripcion = {
  carreras: (signal?: AbortSignal) =>
    peticion<OpcionCarrera[]>('/preinscripcion/carreras', { signal }),
  obtenerBorrador: (signal?: AbortSignal) =>
    peticion<{ datos: DatosPreinscripcion; paso: number } | null>('/preinscripcion/borrador', { signal }),
  guardarBorrador: (datos: DatosPreinscripcion, paso: number, signal?: AbortSignal) =>
    peticion<void>('/preinscripcion/borrador', { metodo: 'PUT', cuerpo: { datos, paso }, signal }),
  enviar: (datos: DatosPreinscripcion, claveIdempotencia: string) =>
    peticion<Recibo>('/preinscripcion/envios', { metodo: 'POST', cuerpo: datos, idempotencia: claveIdempotencia }),
}

export const apiInscripcion = {
  oferta: (carreraId: string, signal?: AbortSignal) =>
    peticion<Comision[]>(`/inscripcion/oferta?carrera=${encodeURIComponent(carreraId)}`, { signal }),
  inscripciones: (signal?: AbortSignal) => peticion<InscripcionAlumno[]>('/inscripcion/inscripciones', { signal }),
  inscribir: (comisionId: string, claveIdempotencia: string) =>
    peticion<InscripcionAlumno>('/inscripcion/inscripciones', {
      metodo: 'POST',
      cuerpo: { comisionId },
      idempotencia: claveIdempotencia,
    }),
  cancelar: (inscripcionId: string) =>
    peticion<void>(`/inscripcion/inscripciones/${encodeURIComponent(inscripcionId)}`, { metodo: 'DELETE' }),
}

export const apiNotas = {
  listar: (signal?: AbortSignal) => peticion<RegistroNota[]>('/notas', { signal }),
}

export const apiAcceso = {
  // Siempre responde 202 con el mismo mensaje, exista o no la cuenta (sin enumeración).
  solicitarRecuperacion: (identificador: string) =>
    peticion<{ mensaje: string }>('/acceso/recuperacion', { metodo: 'POST', cuerpo: { identificador } }),
  confirmarRecuperacion: (token: string, nuevaClave: string) =>
    peticion<void>('/acceso/recuperacion/confirmacion', {
      metodo: 'POST',
      cuerpo: { token, nuevaClave },
    }),
}
