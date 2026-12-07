// Cliente HTTP del modulo knowledge. Solo habla con /api/demo/v1/knowledge (contracts/knowledge-v1.yaml).
// Datos sinteticos servidos por el backend. Sin GET de listados en el contrato: las listas viven en la sesion de la pantalla.

import { cabeceraCsrf } from '../acceso/csrf'
import type { RespuestaEstado, Scope } from './logica'

export const BASE_KNOWLEDGE = '/api/demo/v1/knowledge'

export class ErrorKnowledge extends Error {
  readonly status: number
  readonly codigo: string

  constructor(status: number, codigo: string, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorKnowledge'
    this.status = status
    this.codigo = codigo
  }
}

export function mensajeErrorKnowledge(e: unknown): string {
  if (!(e instanceof ErrorKnowledge)) return 'Ocurrió un error inesperado. Reintentá en unos minutos.'
  switch (e.codigo) {
    case 'SIN_MEMBRESIA':
    case 'MEMBRESIA_REVOCADA':
      return 'No tenés membresía activa en este alcance.'
    case 'CUOTA_LLAMADAS':
      return 'Se agotó la cuota diaria de llamadas. Volvé mañana.'
    case 'CUOTA_TOKENS':
      return 'Se agotó la cuota diaria de tokens. Volvé mañana.'
    case 'REVISOR_ES_AUTOR':
      return 'El revisor no puede ser el autor del aporte.'
    case 'CONFLICTO_REVISION':
      return 'El aporte cambió desde que lo abriste. Actualizá la revisión esperada.'
    case 'PII_BLOQUEADA':
      return 'El texto contiene datos personales y no se puede publicar.'
    case 'LICENCIA_NO_PERMITIDA':
      return 'La licencia no está permitida para aportes.'
    case 'DOI_INVALIDO':
      return 'Hay un DOI inválido en los registros.'
    case 'CONFLICTO_METADATA':
      return 'Los metadatos de una fuente no coinciden con una versión ya ingerida.'
    default:
      return e.message
  }
}

async function enviar<T>(ruta: string, cuerpo?: unknown, signal?: AbortSignal): Promise<T> {
  const cabeceras: Record<string, string> = { Accept: 'application/json' }
  if (cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json'
  Object.assign(cabeceras, await cabeceraCsrf())

  const respuesta = await fetch(`${BASE_KNOWLEDGE}${ruta}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: cabeceras,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    signal,
  })

  if (!respuesta.ok) {
    let codigo = 'error_http'
    let mensaje = `No se pudo completar la operación (HTTP ${respuesta.status}).`
    try {
      const d = (await respuesta.json()) as { codigo?: string; mensaje?: string }
      codigo = d.codigo ?? codigo
      mensaje = d.mensaje ?? mensaje
    } catch {
      // Sin JSON: se conserva el mensaje generico.
    }
    throw new ErrorKnowledge(respuesta.status, codigo, mensaje)
  }
  return (await respuesta.json()) as T
}

export type FragmentoDto = {
  id?: string
  ref?: string
  texto: string
  doi?: string
  titulo?: string
  tituloFuente?: string
}
export type CitaDto = { ref: string; doi: string }
export type ClaimDto = { texto: string; citas: CitaDto[] }
export type RespuestaDto = { estado: RespuestaEstado; motivo?: string; claims?: ClaimDto[] }
export type AporteDto = { id: string; estado?: string; revision?: number }
export type ResultadoBorrado = {
  estado: string
  aportesBorrados: number
  revisionesBorradas: number
  membresiasBorradas: number
  auditoriasAnonimizadas: number
  epoch: number
}
export type RegistroFuenteDto = {
  doiCrudo: string
  version: string
  titulo: string
  origen: string
  licencia: string
  retractacion: string
}

export function buscar(scope: Scope, scopeId: string, consulta: string): Promise<{ fragmentos?: FragmentoDto[] }> {
  return enviar('/search', { scope, scopeId, consulta })
}

export function responder(scope: Scope, scopeId: string, consulta: string, signal?: AbortSignal): Promise<RespuestaDto> {
  return enviar('/answers', { scope, scopeId, consulta }, signal)
}

export function ingerirFuentes(
  scope: Scope,
  scopeId: string,
  disciplina: string,
  registros: RegistroFuenteDto[],
): Promise<{ versionesNuevas?: number; descartados?: number }> {
  return enviar('/sources', { scope, scopeId, disciplina, registros })
}

export function crearEdicion(
  scope: Scope,
  scopeId: string,
  disciplina: string,
  versiones: string[],
): Promise<{ id?: string; claveEdicion?: string; generacion?: number; creada?: boolean }> {
  return enviar('/editions', { scope, scopeId, disciplina, versiones })
}

export function crearAporte(scope: Scope, scopeId: string, body: string, license: string): Promise<AporteDto> {
  return enviar('/contributions', { scope, scopeId, body, license })
}

export function revisarAporte(
  id: string,
  decision: string,
  expectedRevision: number,
): Promise<{ estado?: string; revision?: number }> {
  return enviar(`/contributions/${encodeURIComponent(id)}/reviews`, { decision, expectedRevision })
}

export function retractarAporte(id: string): Promise<{ estado?: string; revision?: number; epoch?: number }> {
  return enviar(`/contributions/${encodeURIComponent(id)}/retraction`)
}
/** Supresion del sujeto autenticado: borra aportes y revisiones del tenant y anonimiza su auditoria. */
export function borrarAportes(): Promise<ResultadoBorrado> {
  return enviar('/borrado-sujeto', {})
}
