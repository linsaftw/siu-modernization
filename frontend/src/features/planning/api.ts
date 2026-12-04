// Cliente de /api/demo/v1/planning. Un 401 vence la sesion: nunca se trata como vacio.
import { cabeceraCsrf } from '../acceso/csrf'

export const BASE_PLANNING = '/api/demo/v1/planning'

export class ErrorPlanning extends Error {
  readonly status: number
  readonly codigo: string
  constructor(status: number, codigo: string, mensaje: string) {
    super(mensaje)
    this.status = status
    this.codigo = codigo
  }
}

export interface Informe {
  id: string
  code: string
  title: string
  estado: string
  revision: number
  author_id: string
}

async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown, ifMatch?: number): Promise<{ datos: T; etag: string | null }> {
  const cabeceras: Record<string, string> = {}
  if (cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json'
  if (metodo !== 'GET') Object.assign(cabeceras, await cabeceraCsrf())
  if (ifMatch !== undefined) cabeceras['If-Match'] = `"${ifMatch}"`
  const r = await fetch(`${BASE_PLANNING}${ruta}`, {
    method: metodo,
    credentials: 'same-origin',
    headers: cabeceras,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
  if (r.status === 401) throw new ErrorPlanning(401, 'SESION_VENCIDA', 'La sesion vencio. Ingrese de nuevo.')
  const datos = (await r.json().catch(() => null)) as unknown
  if (!r.ok) {
    const err = (datos ?? {}) as { code?: string; message?: string }
    throw new ErrorPlanning(r.status, err.code ?? 'ERROR', err.message ?? `HTTP ${r.status}`)
  }
  return { datos: datos as T, etag: r.headers.get('etag') }
}

export const crearInforme = (code: string, title: string) =>
  pedir<Informe>('POST', '/informes', { code, title })

export const obtenerInforme = (id: string) => pedir<Informe>('GET', `/informes/${encodeURIComponent(id)}`)

export const cambiarEstadoInforme = (id: string, revision: number, estado: string) =>
  pedir<Informe>('PATCH', `/informes/${encodeURIComponent(id)}/estado`, { estado }, revision)

export const aprobarInforme = (id: string, revision: number, comentario: string) =>
  pedir<Informe>('POST', `/informes/${encodeURIComponent(id)}/aprobacion`, { comentario }, revision)

export const registrarMedicion = (body: {
  processCode: string
  actorRole: string
  mode: 'MANUAL' | 'ASSISTED'
  baselineMinutes: string
  actualMinutes: string
  reworkMinutes: string
}) => pedir<unknown>('POST', '/mediciones', body)
