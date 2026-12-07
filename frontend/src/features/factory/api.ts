// Cliente HTTP del panel de la fábrica. Sólo lectura: ninguna función ejecuta la CLI ni escribe.
// Los errores se traducen aquí a tipos acotados; nunca se propaga el cuerpo crudo del servidor
// (puede contener trazas o datos sensibles) ni se muestra un código HTTP sin contexto.

export const BASE_FABRICA = '/api/demo/v1/factory'

export interface Paginacion {
  readonly offset?: number
  readonly limit?: number
}

export interface RespuestaBase {
  readonly disponible: boolean
  readonly run_id?: string | null
  readonly motivo?: string | null
  readonly origen?: string | null
}

export interface RespuestaEstado extends RespuestaBase {
  readonly informe: unknown
}

export interface RespuestaLedger extends RespuestaBase {
  readonly total: number
  readonly invalidas: number
  readonly offset: number
  readonly limit: number
  readonly eventos: readonly unknown[]
}

export interface Presupuesto {
  readonly limite: string | null
  readonly consumo: string | null
  readonly estado_costo: 'unknown' | 'partial' | 'known'
  readonly excedido: boolean | null
}

export interface RespuestaPresupuesto extends RespuestaBase {
  readonly presupuesto: Presupuesto | null
}

export interface TareaPlan {
  readonly id: string
  readonly owner: string
  readonly deps: readonly string[]
  readonly paths: readonly string[]
}

export interface RespuestaDag extends RespuestaBase {
  readonly base_sha?: string | null
  readonly orden?: readonly string[]
  readonly total: number
  readonly offset: number
  readonly limit: number
  readonly tareas: readonly TareaPlan[]
}

export interface Tap {
  readonly tests: number
  readonly pass: number
  readonly fail: number
  readonly skipped: number
}

export interface ResultadoRun {
  readonly exitCode: number | null
  readonly timedOut: boolean
  readonly durationMs: number
  readonly tap: Tap
}

export interface Baseline {
  readonly veredicto: 'PASS' | 'FAIL' | 'INVALID'
  readonly etiqueta: 'synthetic' | 'real'
  readonly motivo: string
  readonly test_hash: string | null
  readonly rojo: ResultadoRun | null
  readonly verde: ResultadoRun | null
}

export interface RespuestaBaseline extends RespuestaBase {
  readonly baseline: Baseline | null
}

export interface ArtefactoRevision {
  readonly path: string
  readonly sha256: string
}

export interface Revision {
  readonly run_id: string
  readonly base_sha: string
  readonly head_sha: string
  readonly artifact_hash: string
  readonly revisor: string | null
  readonly decision: 'APPROVE' | 'REJECT' | null
  readonly hallazgos: number | null
  readonly aprobada_para_este_sha: boolean
  readonly artefactos: readonly ArtefactoRevision[]
}

export interface RespuestaRevision extends RespuestaBase {
  readonly revision: Revision | null
  readonly total: number
  readonly offset: number
  readonly limit: number
  readonly artefactos: readonly ArtefactoRevision[]
}

export interface FilaLicencia {
  readonly proyecto: string
  readonly licencia: string
  readonly componentes: number
  readonly clasificacion: string
}

export interface RespuestaLicencias extends RespuestaBase {
  readonly sboms?: number
  readonly total: number
  readonly offset: number
  readonly limit: number
  readonly filas: readonly FilaLicencia[]
  readonly componentes_sin_licencia: number
  readonly licencias_prohibidas: number
}

export interface Control {
  readonly id: string
  readonly titulo: string
  readonly estado: 'activo'
  readonly evidencia: string
  readonly detalle: string
}

export interface RespuestaControles extends RespuestaBase {
  readonly ejecuta_desde_api: boolean
  readonly controles: readonly Control[]
  readonly allowlist: {
    readonly acciones_aprobadas: readonly string[]
    readonly origen: string
  }
}

// `estado === 0` significa fallo de red; el mensaje del fetch original nunca se conserva.
export class ErrorFabrica extends Error {
  readonly estado: number
  readonly codigo: string | null

  constructor(estado: number, codigo: string | null = null) {
    super(estado === 501 ? 'capacidad no disponible en esta versión' : `HTTP ${estado}`)
    this.name = 'ErrorFabrica'
    this.estado = estado
    this.codigo = codigo
  }
}

/** 501 (o el código de capacidad no implementada) es una ausencia declarada, no un fallo de carga. */
export function esCapacidadNoImplementada(error: unknown): boolean {
  return error instanceof ErrorFabrica
    && (error.estado === 501 || error.codigo === 'CAPACIDAD_NO_IMPLEMENTADA')
}

function consulta(pagina: Paginacion): string {
  const parametros = new URLSearchParams()
  if (pagina.offset !== undefined) {
    parametros.set('offset', String(Math.max(0, Math.trunc(pagina.offset))))
  }
  if (pagina.limit !== undefined) {
    parametros.set('limit', String(Math.min(500, Math.max(1, Math.trunc(pagina.limit)))))
  }
  const cadena = parametros.toString()
  return cadena === '' ? '' : `?${cadena}`
}

async function pedirJson<T>(ruta: string): Promise<T> {
  let respuesta: Response
  try {
    respuesta = await fetch(`${BASE_FABRICA}${ruta}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })
  } catch {
    throw new ErrorFabrica(0)
  }
  if (!respuesta.ok) {
    let codigo: string | null = null
    if (respuesta.status === 501 && respuesta.headers.get('content-type')?.includes('json')) {
      // Sólo se lee el código declarado: el `mensaje` del 501 no se muestra nunca.
      try {
        const cuerpo = await respuesta.json() as { codigo?: unknown } | null
        if (cuerpo && typeof cuerpo.codigo === 'string') codigo = cuerpo.codigo
      } catch {
        // Un 501 con cuerpo ilegible sigue siendo un 501.
      }
    }
    throw new ErrorFabrica(respuesta.status, codigo)
  }
  return (await respuesta.json()) as T
}

export function obtenerEstado(): Promise<RespuestaEstado> {
  return pedirJson<RespuestaEstado>('/estado')
}

export function obtenerLedger(pagina: Paginacion = {}): Promise<RespuestaLedger> {
  return pedirJson<RespuestaLedger>(`/ledger${consulta(pagina)}`)
}

export function obtenerPresupuesto(): Promise<RespuestaPresupuesto> {
  return pedirJson<RespuestaPresupuesto>('/presupuesto')
}

export function obtenerDag(pagina: Paginacion = {}): Promise<RespuestaDag> {
  return pedirJson<RespuestaDag>(`/dag${consulta(pagina)}`)
}

export function obtenerBaseline(): Promise<RespuestaBaseline> {
  return pedirJson<RespuestaBaseline>('/baseline')
}

export function obtenerRevision(pagina: Paginacion = {}): Promise<RespuestaRevision> {
  return pedirJson<RespuestaRevision>(`/revision${consulta(pagina)}`)
}

export function obtenerLicencias(pagina: Paginacion = {}): Promise<RespuestaLicencias> {
  return pedirJson<RespuestaLicencias>(`/licencias${consulta(pagina)}`)
}

export function obtenerControles(): Promise<RespuestaControles> {
  return pedirJson<RespuestaControles>('/controles')
}

// Estas dos rutas declaran 501 en el servidor. Se consultan para reflejar el estado real,
// nunca para simular una ejecución: el panel las marca como capacidad no disponible.
export function obtenerDryRun(): Promise<unknown> {
  return pedirJson<unknown>('/dag/dry-run')
}

export function obtenerCancelacion(): Promise<unknown> {
  return pedirJson<unknown>('/cancelacion')
}
