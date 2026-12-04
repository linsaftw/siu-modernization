// Cliente HTTP de las pantallas docente/admin. Solo habla con la API propia /api/demo/v1.
// No conecta con sistemas reales: los datos del demo son sintéticos y los sirve el backend.

export const BASE_API = '/api/demo/v1'

export class ErrorApi extends Error {
  readonly status: number
  readonly codigo: string

  constructor(status: number, codigo: string, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorApi'
    this.status = status
    this.codigo = codigo
  }
}

function leerCookie(nombre: string): string | undefined {
  const fila = document.cookie.split('; ').find((c) => c.startsWith(`${nombre}=`))
  return fila ? decodeURIComponent(fila.slice(nombre.length + 1)) : undefined
}

export async function pedir<T>(
  ruta: string,
  opciones: { metodo?: 'GET' | 'POST' | 'PUT'; cuerpo?: unknown; idempotencyKey?: string; texto?: boolean } = {},
): Promise<T> {
  const metodo = opciones.metodo ?? 'GET'
  const cabeceras: Record<string, string> = {
    Accept: opciones.texto ? 'text/csv, application/json' : 'application/json',
  }
  if (opciones.cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json'
  if (metodo !== 'GET') {
    const xsrf = leerCookie('XSRF-TOKEN')
    if (xsrf) cabeceras['X-XSRF-TOKEN'] = xsrf
  }
  if (opciones.idempotencyKey) cabeceras['Idempotency-Key'] = opciones.idempotencyKey

  const respuesta = await fetch(`${BASE_API}${ruta}`, {
    method: metodo,
    credentials: 'same-origin',
    headers: cabeceras,
    body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
  })

  if (!respuesta.ok) {
    let codigo = 'error_http'
    let mensaje = `No se pudo completar la operación (HTTP ${respuesta.status}).`
    try {
      const cuerpo = (await respuesta.json()) as { codigo?: string; mensaje?: string }
      codigo = cuerpo.codigo ?? codigo
      mensaje = cuerpo.mensaje ?? mensaje
    } catch {
      // Respuesta sin JSON: se usa el mensaje genérico.
    }
    throw new ErrorApi(respuesta.status, codigo, mensaje)
  }

  return (opciones.texto ? await respuesta.text() : await respuesta.json()) as T
}

export function mensajeDe(e: unknown): string {
  if (e instanceof ErrorApi) return e.message
  return 'Ocurrió un error inesperado. Reintentá en unos minutos.'
}

// ---- Contratos (DTO) consumidos. El OpenAPI oficial lo define el coordinador. ----

export type EscalaDto = { minimo: number; maximo: number; decimales: number; notaAprobacion: number }

export type ActaDto = {
  actaId: string
  estado: 'abierta' | 'cerrada'
  escala: EscalaDto
  alumnos: Array<{
    inscripcionId: string
    legajoSintetico: string
    nombreSintetico: string
    calificacion: string | null
  }>
}

export type ComisionDocenteDto = {
  id: string
  materia: string
  turno: string
  cupo: number
  inscriptos: number
  correlativas: string[]
}

export type FilaAgregadaDto = { grupo: string; poblacion: number; retenidos: number }

export type OperacionPagoDto = {
  id: string
  referencia: string
  montoCentavos: number
  moneda: string
  estado: 'pendiente' | 'confirmado' | 'rechazado'
}

export type AsientoContableDto = { referencia: string; montoCentavos: number }
