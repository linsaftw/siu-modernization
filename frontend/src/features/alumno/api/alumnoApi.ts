// Cliente HTTP del módulo alumno contra los controladores reales del backend (fuente de verdad):
//   preinscripcion: /api/demo/v1/preinscripcion/borradores  (PreinscripcionControlador)
//   inscripcion:    /api/demo/v1/inscripcion/...            (InscripcionController)
//   acceso:         /api/demo/v1/acceso/recuperaciones...   (ControladorAcceso)
//   catalogo:       /api/demo/v1/catalogo/carreras|periodos (CurriculaController, OfertaController)
// Nunca usar /rest/v1 ni /rest/v2. Las vistas de UI (Comision, InscripcionAlumno, Recibo) se derivan
// de los DTOs reales en este archivo; los campos sin equivalente en el backend quedan vacios.

import type { DatosPreinscripcion } from '../dominio/preinscripcion'
import type { RegistroNota } from '../dominio/notas'
import { cabeceraCsrf } from '../../acceso/csrf'

export const BASE_API = '/api/demo/v1'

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

// ---- Tipos de UI ----------------------------------------------------------------------------

export interface OpcionCarrera {
  id: string // codigo de carrera (CarreraDto.codigo); es el "programa" del borrador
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
  id: string // ofertaId
  materia: string
  codigoMateria: string
  turno: string
  cupoDisponible: number
  requisitos: string[]
  cumpleRequisitos: boolean
}

export type EstadoInscripcion = 'CONFIRMADA' | 'EN_ESPERA' | 'CANCELADA'

export interface InscripcionAlumno {
  id: string // UUID de solicitud, o "espera-<id>" para lista de espera
  materia: string
  comision: string
  estado: EstadoInscripcion
  fechaEstado: string
  puedeCancelar: boolean
  reciboNumero?: string
}

// ---- DTOs reales del backend ----------------------------------------------------------------

interface CarreraDto { id: number; institucion: string; codigo: string; nombre: string; tituloOtorgado: string; duracionAnios: number; estado: string }
interface PeriodoDto { id: number; codigo: string; anio: number }
interface BorradorVistaDto {
  id: string
  periodo: string
  programa: string
  estado: string
  version: number
  pasoActual: number
  enviadoEn: string | null
  campos: Record<string, unknown>
  listoParaEnviar: boolean
}
interface ResumenBorradorDto { id: string; periodo: string; programa: string; estado: string; version: number; pasoActual: number; actualizadoEn: string; enviadoEn: string | null }
interface ConfirmacionVistaDto { id: string; codigo: string; periodo: string; programa: string; enviadoEn: string }
interface EnvioRespuestaDto { confirmacion: ConfirmacionVistaDto; reenvio: boolean }
interface OfertaDto { ofertaId: string; codigo: string; nombre: string; cupoTotal: number; lugaresLibres: number; abierta: boolean; bajaHasta: string | null }
interface SolicitudDto { id: string; ofertaId: string; estado: string; origen: string; creadaAt: string; canceladaAt: string | null }
interface InscripcionRespuestaDto { estado: string; ofertaId: string; solicitudId: string | null; esperaId: number | null; posicionEspera: number | null; reproducida: boolean }

// ---- Peticiones -----------------------------------------------------------------------------

interface OpcionesPeticion {
  metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  cuerpo?: unknown
  idempotencia?: string
  /** true solo en rutas que exigen sesion iniciada: un 401 aqui significa sesion vencida. */
  conSesion?: boolean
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
    const info = (cuerpo ?? {}) as { codigo?: string; mensaje?: string; detail?: string; reintentarEn?: number }
    const retry = respuesta.headers.get('Retry-After')
    throw new ErrorApi(
      respuesta.status,
      info.codigo ?? `HTTP_${respuesta.status}`,
      info.mensaje ?? mensajeGenerico(respuesta.status, opciones.conSesion === true),
      info.reintentarEn ?? (retry ? Number(retry) : undefined),
    )
  }
  return cuerpo as T
}

/** Mensaje para el usuario. El texto de "sesion vencida" solo sale para rutas con sesion (conSesion). */
export function mensajeGenerico(estado: number, conSesion = false): string {
  if (estado === 401 && conSesion) return 'Tu sesión venció. Volvé a ingresar para seguir.'
  if (estado === 401) return 'No pudimos completar la acción. Intentá de nuevo.'
  if (estado === 403) return 'No tenés permiso para realizar esta acción.'
  if (estado === 404) return 'No encontramos lo que buscás.'
  if (estado === 409) return 'Esta acción ya se registró o entró en conflicto con otra. Revisá el estado actual.'
  if (estado === 422) return 'Revisá los datos: alguno no tiene un formato válido.'
  if (estado === 429) return 'Hiciste demasiados intentos. Esperá un momento antes de volver a probar.'
  if (estado >= 500) return 'Hubo un problema de nuestro lado. Probá de nuevo en unos minutos.'
  return 'No pudimos completar la acción. Intentá de nuevo.'
}

// ---- Preinscripcion --------------------------------------------------------------------------

// Campo de UI -> clave snake_case del backend (CampoPreinscripcion.java), agrupada por paso.
const PASO_CLAVE = ['datos_personales', 'contacto', 'formacion', 'documentacion'] as const
const CAMPOS_BACKEND: Record<string, { paso: number; clave: string }> = {
  apellido: { paso: 0, clave: 'apellido' },
  nombre: { paso: 0, clave: 'nombre' },
  tipoDocumento: { paso: 0, clave: 'tipo_documento' },
  numeroDocumento: { paso: 0, clave: 'numero_documento' },
  fechaNacimiento: { paso: 0, clave: 'fecha_nacimiento' },
  correo: { paso: 1, clave: 'email' },
  telefono: { paso: 1, clave: 'telefono' },
  domicilioCalle: { paso: 1, clave: 'domicilio_calle' },
  domicilioNumero: { paso: 1, clave: 'domicilio_numero' },
  localidad: { paso: 1, clave: 'localidad' },
  codigoPostal: { paso: 1, clave: 'codigo_postal' },
  turno: { paso: 2, clave: 'turno' },
  aceptaDatos: { paso: 3, clave: 'acepta_datos' },
  aceptaVeracidad: { paso: 3, clave: 'acepta_veracidad' },
}

function aCamposPaso(datos: DatosPreinscripcion): Record<number, Record<string, unknown>> {
  const porPaso: Record<number, Record<string, unknown>> = {}
  for (const [campoUi, destino] of Object.entries(CAMPOS_BACKEND)) {
    const valor = (datos as unknown as Record<string, unknown>)[campoUi]
    if (valor === undefined || valor === '') continue
    porPaso[destino.paso] = { ...porPaso[destino.paso], [destino.clave]: valor }
  }
  return porPaso
}

function aBorradorUi(vista: BorradorVistaDto): { id: string; version: number; datos: DatosPreinscripcion; paso: number } {
  const datos: Record<string, unknown> = {}
  for (const [campoUi, destino] of Object.entries(CAMPOS_BACKEND)) {
    if (vista.campos[destino.clave] !== undefined) datos[campoUi] = vista.campos[destino.clave]
  }
  datos.carreraId = vista.programa
  return {
    id: vista.id,
    version: vista.version,
    datos: datos as unknown as DatosPreinscripcion,
    paso: Math.max(0, Math.min(vista.pasoActual, PASO_CLAVE.length - 1)),
  }
}

async function borradorActivo(signal?: AbortSignal): Promise<ResumenBorradorDto | undefined> {
  const lista = await peticion<ResumenBorradorDto[]>('/preinscripcion/borradores', { conSesion: true, signal })
  return lista.find((b) => b.enviadoEn === null)
}

export const apiPreinscripcion = {
  carreras: async (signal?: AbortSignal): Promise<OpcionCarrera[]> => {
    const carreras = await peticion<CarreraDto[]>('/catalogo/carreras', { conSesion: true, signal })
    return carreras
      .filter((c) => c.estado === 'ACTIVA' || c.estado === undefined)
      .map((c) => ({ id: c.codigo, nombre: c.nombre, sedes: [] }))
  },
  obtenerBorrador: async (signal?: AbortSignal) => {
    const resumen = await borradorActivo(signal)
    if (!resumen) return null
    const vista = await peticion<BorradorVistaDto>(`/preinscripcion/borradores/${encodeURIComponent(resumen.id)}`, {
      conSesion: true,
      signal,
    })
    return aBorradorUi(vista)
  },
  /** Autosave: abre el borrador si no existe (periodo = ultimo periodo del catalogo) y guarda el paso. */
  guardarBorrador: async (datos: DatosPreinscripcion, paso: number, signal?: AbortSignal) => {
    let resumen = await borradorActivo(signal)
    if (!resumen) {
      const periodos = await peticion<PeriodoDto[]>('/catalogo/periodos', { conSesion: true, signal })
      const periodo = periodos[periodos.length - 1]?.codigo
      if (!periodo || !datos.carreraId) return
      const creado = await peticion<BorradorVistaDto>('/preinscripcion/borradores', {
        metodo: 'POST',
        cuerpo: { periodo, programa: datos.carreraId },
        conSesion: true,
        signal,
      })
      resumen = { id: creado.id, periodo, programa: creado.programa, estado: creado.estado, version: creado.version, pasoActual: 0, actualizadoEn: '', enviadoEn: null }
    }
    let version = resumen.version
    const porPaso = aCamposPaso(datos)
    for (const indice of Object.keys(porPaso).map(Number).sort()) {
      const vista = await peticion<BorradorVistaDto>(
        `/preinscripcion/borradores/${encodeURIComponent(resumen.id)}/pasos/${PASO_CLAVE[indice]}`,
        { metodo: 'PUT', cuerpo: { version, campos: porPaso[indice] }, conSesion: true, signal },
      )
      version = vista.version
    }
    void paso
    return resumen.id
  },
  /** Envia el borrador activo. Requiere que el backend tenga todos los campos obligatorios de los pasos. */
  enviar: async (datos: DatosPreinscripcion, claveIdempotencia: string): Promise<Recibo> => {
    await apiPreinscripcion.guardarBorrador(datos, 0)
    const resumen = await borradorActivo()
    if (!resumen) throw new ErrorApi(409, 'SIN_BORRADOR', 'No encontramos un borrador para enviar. Empezá de nuevo.')
    const envio = await peticion<EnvioRespuestaDto>(`/preinscripcion/borradores/${encodeURIComponent(resumen.id)}/enviar`, {
      metodo: 'POST',
      cuerpo: { version: resumen.version },
      idempotencia: claveIdempotencia,
      conSesion: true,
    })
    const c = envio.confirmacion
    return { numero: c.codigo, emitidoEn: c.enviadoEn, carrera: c.programa, sede: '', estado: 'RECIBIDA' }
  },
}

// ---- Inscripcion -----------------------------------------------------------------------------

function estadoUi(s: { estado: string; canceladaAt?: string | null }): EstadoInscripcion {
  if (s.canceladaAt || s.estado === 'CANCELADA') return 'CANCELADA'
  if (s.estado === 'EN_ESPERA') return 'EN_ESPERA'
  return 'CONFIRMADA'
}

export const apiInscripcion = {
  /** GET /inscripcion/ofertas. La carrera no es filtro en el backend: se ignora el id de carrera. */
  oferta: async (_carreraId: string, signal?: AbortSignal): Promise<Comision[]> => {
    const ofertas = await peticion<OfertaDto[]>('/inscripcion/ofertas', { conSesion: true, signal })
    return ofertas.map((o) => ({
      id: o.ofertaId,
      materia: o.nombre,
      codigoMateria: o.codigo,
      turno: '',
      cupoDisponible: o.lugaresLibres,
      requisitos: [],
      cumpleRequisitos: o.abierta,
    }))
  },
  inscripciones: async (signal?: AbortSignal): Promise<InscripcionAlumno[]> => {
    const solicitudes = await peticion<SolicitudDto[]>('/inscripcion/solicitudes', { conSesion: true, signal })
    return solicitudes.map((s) => ({
      id: s.id,
      materia: s.ofertaId,
      comision: s.ofertaId,
      estado: estadoUi({ estado: s.estado, canceladaAt: s.canceladaAt }),
      fechaEstado: s.canceladaAt ?? s.creadaAt,
      puedeCancelar: !s.canceladaAt,
    }))
  },
  /** POST /inscripcion/solicitudes. Idempotency-Key obligatorio (ver InscripcionController). 201 confirma, 202 espera. */
  inscribir: async (ofertaId: string, claveIdempotencia: string): Promise<InscripcionAlumno> => {
    const r = await peticion<InscripcionRespuestaDto>('/inscripcion/solicitudes', {
      metodo: 'POST',
      cuerpo: { ofertaId },
      idempotencia: claveIdempotencia,
      conSesion: true,
    })
    const enEspera = r.estado === 'EN_ESPERA'
    return {
      id: r.solicitudId ?? `espera-${r.esperaId ?? ofertaId}`,
      materia: r.ofertaId,
      comision: r.ofertaId,
      estado: enEspera ? 'EN_ESPERA' : 'CONFIRMADA',
      fechaEstado: new Date().toISOString(),
      puedeCancelar: !enEspera || r.esperaId == null,
    }
  },
  /** POST /inscripcion/solicitudes/{id}/cancelacion. Las entradas de espera se dan de baja por otra ruta. */
  cancelar: async (inscripcionId: string): Promise<void> => {
    if (inscripcionId.startsWith('espera-')) {
      await peticion<void>(`/inscripcion/lista-espera/${encodeURIComponent(inscripcionId.slice('espera-'.length))}`, {
        metodo: 'DELETE',
        conSesion: true,
      })
      return
    }
    await peticion<SolicitudDto>(`/inscripcion/solicitudes/${encodeURIComponent(inscripcionId)}/cancelacion`, {
      metodo: 'POST',
      conSesion: true,
    })
  },
}

// ---- Notas (alumno) --------------------------------------------------------------------------

export const apiNotas = {
  /**
   * El backend no expone notas por alumno: solo /notas/actas (docente). Hasta que exista la ruta
   * de alumno, la pantalla recibe un error explicito en lugar de llamar a una ruta inexistente.
   */
  listar: async (_signal?: AbortSignal): Promise<RegistroNota[]> => {
    throw new ErrorApi(
      404,
      'SIN_RUTA_ALUMNO',
      'Las notas del alumno todavía no están disponibles en el demo. Consultá a tu docente.',
    )
  },
}

// ---- Acceso (recuperacion) -------------------------------------------------------------------

export const apiAcceso = {
  /** POST /acceso/recuperaciones con { usuario }. Responde 202 con mensaje uniforme (sin enumeracion). */
  solicitarRecuperacion: (identificador: string) =>
    peticion<{ mensaje: string }>('/acceso/recuperaciones', { metodo: 'POST', cuerpo: { usuario: identificador } }),
  /** POST /acceso/recuperaciones/confirmaciones con { token, clave }. 204 si fue bien. */
  confirmarRecuperacion: (token: string, nuevaClave: string) =>
    peticion<void>('/acceso/recuperaciones/confirmaciones', {
      metodo: 'POST',
      cuerpo: { token, clave: nuevaClave },
    }),
}
