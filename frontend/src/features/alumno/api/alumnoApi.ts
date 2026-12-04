// Cliente HTTP del módulo alumno contra los controladores reales del backend (fuente de verdad):
//   preinscripcion: /api/demo/v1/preinscripcion/borradores  (PreinscripcionControlador)
//   inscripcion:    /api/demo/v1/inscripcion/...            (InscripcionController)
//   acceso:         /api/demo/v1/acceso/recuperaciones...   (ControladorAcceso)
//   catalogo:       /api/demo/v1/catalogo/carreras|periodos (CurriculaController, OfertaController)
// Nunca usar /rest/v1 ni /rest/v2. Las vistas de UI (Comision, InscripcionAlumno, Recibo) se derivan
// de los DTOs reales en este archivo; los campos sin equivalente en el backend quedan vacios.

import {
  DATOS_VACIOS,
  aCamposBackend,
  campoDesdeClaveBackend,
  clavePasoBackend,
  desdeCamposBackend,
  indicePasoDesdeBackend,
  type CampoPreinscripcion,
  type DatosPreinscripcion,
  type PasoPreinscripcion,
} from '../dominio/preinscripcion'
import type { RegistroNota } from '../dominio/notas'
import { cabeceraCsrf } from '../../acceso/csrf'

export const BASE_API = '/api/demo/v1'

export class ErrorApi extends Error {
  readonly estado: number
  readonly codigo: string
  readonly reintentarEn?: number // segundos, si el servidor lo informa (429)
  /** Errores por campo (422): clave del backend -> mensaje. */
  readonly errores?: Record<string, string>

  constructor(estado: number, codigo: string, mensaje: string, reintentarEn?: number, errores?: Record<string, string>) {
    super(mensaje)
    this.name = 'ErrorApi'
    this.estado = estado
    this.codigo = codigo
    this.reintentarEn = reintentarEn
    this.errores = errores
  }
}

// ---- Tipos de UI ----------------------------------------------------------------------------

export interface OpcionCarrera {
  id: string // codigo de carrera (CarreraDto.codigo); es el "programa" del borrador
  nombre: string
}

export interface Recibo {
  numero: string
  emitidoEn: string
  carrera: string
  estado: 'RECIBIDA' | 'EN_REVISION'
}

export interface BorradorPreinscripcion {
  id: string
  version: number
  datos: DatosPreinscripcion
  /** Indice (0-based) del paso que corresponde mostrar al reanudar. */
  pasoIndice: number
  listoParaEnviar: boolean
}

export interface ResultadoGuardado {
  borrador: BorradorPreinscripcion
  /** true si el servidor tenia una version mas nueva: el borrador local se reemplazo por la remota. */
  recargado: boolean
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
interface OfertaDto { ofertaId: string; codigo: string; nombre: string; carreraId: string; cupoTotal: number; lugaresLibres: number; abierta: boolean; bajaHasta: string | null }
interface ReciboDto { id: number; numeroRecibo: string; solicitudId: string; tipo: 'INSCRIPCION' | 'ANULACION' | string; emitidoAt: string; contenido: string; sha256: string }
interface SolicitudDto { id: string; ofertaId: string; estado: string; origen: string; creadaAt: string; canceladaAt: string | null }
// numeroRecibo: REC-AAAA-NNNNNN en el POST (null si queda en lista de espera).
interface InscripcionRespuestaDto { estado: string; ofertaId: string; solicitudId: string | null; esperaId: number | null; posicionEspera: number | null; reproducida: boolean; numeroRecibo?: string | null }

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
    const info = (cuerpo ?? {}) as {
      codigo?: string
      mensaje?: string
      reintentarEn?: number
      errores?: Record<string, string>
    }
    const retry = respuesta.headers.get('Retry-After')
    throw new ErrorApi(
      respuesta.status,
      info.codigo ?? `HTTP_${respuesta.status}`,
      info.mensaje ?? mensajeGenerico(respuesta.status, opciones.conSesion === true),
      info.reintentarEn ?? (retry ? Number(retry) : undefined),
      info.errores,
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

const RUTA_BORRADORES = '/preinscripcion/borradores'

function aBorrador(vista: BorradorVistaDto): BorradorPreinscripcion {
  return {
    id: vista.id,
    version: vista.version,
    datos: { ...DATOS_VACIOS, ...desdeCamposBackend(vista.campos), carreraId: vista.programa },
    pasoIndice: indicePasoDesdeBackend(vista.pasoActual),
    listoParaEnviar: vista.listoParaEnviar,
  }
}

async function leerBorrador(id: string, signal?: AbortSignal): Promise<BorradorVistaDto> {
  return peticion<BorradorVistaDto>(`${RUTA_BORRADORES}/${encodeURIComponent(id)}`, { conSesion: true, signal })
}

/** Errores 422 del backend a campos de UI. Claves desconocidas quedan en el mensaje general. */
export function erroresDeCampo(error: ErrorApi): Partial<Record<CampoPreinscripcion, string>> {
  const salida: Partial<Record<CampoPreinscripcion, string>> = {}
  for (const [clave, mensaje] of Object.entries(error.errores ?? {})) {
    const campo = campoDesdeClaveBackend(clave)
    if (campo) salida[campo] = mensaje
  }
  return salida
}

export const apiPreinscripcion = {
  carreras: async (signal?: AbortSignal): Promise<OpcionCarrera[]> => {
    const carreras = await peticion<CarreraDto[]>('/catalogo/carreras', { conSesion: true, signal })
    return carreras
      .filter((c) => c.estado === 'ACTIVA' || c.estado === undefined)
      .map((c) => ({ id: c.codigo, nombre: c.nombre }))
  },

  /** Borrador activo (no enviado) del titular, si existe. */
  obtenerBorrador: async (signal?: AbortSignal): Promise<BorradorPreinscripcion | null> => {
    const lista = await peticion<ResumenBorradorDto[]>(RUTA_BORRADORES, { conSesion: true, signal })
    const activo = lista.find((b) => b.enviadoEn === null)
    if (!activo) return null
    return aBorrador(await leerBorrador(activo.id, signal))
  },

  /**
   * Guarda los campos de un paso con la version que vio el cliente. Si no hay borrador, lo abre con el
   * ultimo periodo del catalogo y la carrera elegida. 409 = version vieja: se devuelve la version remota
   * con recargado=true (el cliente reemplaza sus datos; nunca pisa cambios ajenos).
   */
  guardarPaso: async (args: {
    borradorId: string | null
    version: number
    paso: PasoPreinscripcion
    datos: DatosPreinscripcion
    signal?: AbortSignal
  }): Promise<ResultadoGuardado> => {
    const { signal, paso, datos } = args
    let id = args.borradorId
    let version = args.version
    if (!id) {
      if (!datos.carreraId) throw new ErrorApi(422, 'SIN_CARRERA', 'Elegí la carrera antes de guardar.', undefined, { carreraId: 'Elegí la carrera.' })
      const periodos = await peticion<PeriodoDto[]>('/catalogo/periodos', { conSesion: true, signal })
      const periodo = periodos[periodos.length - 1]?.codigo
      if (!periodo) throw new ErrorApi(503, 'SIN_PERIODO', 'No hay un período abierto para preinscribirse.')
      const creado = await peticion<BorradorVistaDto>(RUTA_BORRADORES, {
        metodo: 'POST',
        cuerpo: { periodo, programa: datos.carreraId },
        conSesion: true,
        signal,
      })
      id = creado.id
      version = creado.version
    }
    try {
      const vista = await peticion<BorradorVistaDto>(
        `${RUTA_BORRADORES}/${encodeURIComponent(id)}/pasos/${clavePasoBackend(paso.clave)}`,
        {
          metodo: 'PUT',
          cuerpo: { version, campos: aCamposBackend(paso, datos) },
          conSesion: true,
          signal,
        },
      )
      return { borrador: aBorrador(vista), recargado: false }
    } catch (error) {
      if (error instanceof ErrorApi && error.estado === 409) {
        return { borrador: aBorrador(await leerBorrador(id, signal)), recargado: true }
      }
      throw error
    }
  },

  /** Envia el borrador con la version actual. 409 = version vieja; el llamador vuelve a leer el borrador. */
  enviar: async (args: { borradorId: string; version: number; claveIdempotencia: string; carreras?: OpcionCarrera[] }): Promise<Recibo> => {
    const envio = await peticion<EnvioRespuestaDto>(
      `${RUTA_BORRADORES}/${encodeURIComponent(args.borradorId)}/enviar`,
      {
        metodo: 'POST',
        cuerpo: { version: args.version },
        idempotencia: args.claveIdempotencia,
        conSesion: true,
      },
    )
    const c = envio.confirmacion
    const nombreCarrera = args.carreras?.find((x) => x.id === c.programa)?.nombre ?? c.programa
    return { numero: c.codigo, emitidoEn: c.enviadoEn, carrera: nombreCarrera, estado: 'RECIBIDA' }
  },
}

// ---- Inscripcion -----------------------------------------------------------------------------

function estadoUi(s: { estado: string; canceladaAt?: string | null }): EstadoInscripcion {
  if (s.canceladaAt || s.estado === 'CANCELADA') return 'CANCELADA'
  if (s.estado === 'EN_ESPERA') return 'EN_ESPERA'
  return 'CONFIRMADA'
}

/** Ultimo recibo de INSCRIPCION de una solicitud (los de ANULACION no cuentan como comprobante). */
async function reciboInscripcion(solicitudId: string, signal?: AbortSignal): Promise<string | undefined> {
  const recibos = await peticion<ReciboDto[]>(`/inscripcion/solicitudes/${encodeURIComponent(solicitudId)}/recibos`, {
    conSesion: true,
    signal,
  })
  const inscripciones = recibos.filter((r) => r.tipo === 'INSCRIPCION')
  if (inscripciones.length === 0) return undefined
  return inscripciones.reduce((a, b) => (b.id > a.id ? b : a)).numeroRecibo
}

/** Mensajes de negocio de inscripcion. El backend responde ProblemDetail sin 'mensaje': la UI lo traduce por codigo. */
const MENSAJE_INSCRIPCION: Record<string, string> = {
  oferta_de_otra_carrera: 'Esa materia no pertenece a la carrera que elegiste. Elegí la carrera correcta de la materia y volvé a intentar.',
  oferta_cerrada: 'La oferta está cerrada y no admite inscripciones.',
  requisitos_no_cumplidos: 'No cumplís los requisitos para esta materia.',
  ya_inscripto: 'Ya estás inscripto en esta materia.',
  ya_en_lista_espera: 'Ya estás en la lista de espera de esta materia.',
  cupo_agotado: 'Se agotó el cupo mientras confirmabas. Probá de nuevo para anotarte en lista de espera.',
  clave_con_otro_cuerpo: 'La operación anterior no coincide con esta. Recargá la página e intentá de nuevo.',
  oferta_no_encontrada: 'La materia ya no está disponible.',
}

/** Nombres de materia por ofertaId: las solicitudes del backend solo traen el ofertaId. */
async function mapaOfertas(signal?: AbortSignal): Promise<Map<string, OfertaDto>> {
  const ofertas = await peticion<OfertaDto[]>('/inscripcion/ofertas', { conSesion: true, signal })
  return new Map(ofertas.map((o) => [o.ofertaId, o]))
}

export const apiInscripcion = {
  /**
   * GET /inscripcion/ofertas?carreraId=. El backend filtra por carrera (solo ofertas de esa carrera).
   * El backend no envia turno ni requisitos: turno queda vacio y requisitos sin dato (ver Comision).
   */
  oferta: async (carreraId: string, signal?: AbortSignal): Promise<Comision[]> => {
    const ofertas = await peticion<OfertaDto[]>(`/inscripcion/ofertas?carreraId=${encodeURIComponent(carreraId)}`, {
      conSesion: true,
      signal,
    })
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
  /** Historial del alumno con nombre de materia y numero de recibo (GET recibos por solicitud). */
  inscripciones: async (signal?: AbortSignal): Promise<InscripcionAlumno[]> => {
    const [solicitudes, ofertas] = await Promise.all([
      peticion<SolicitudDto[]>('/inscripcion/solicitudes', { conSesion: true, signal }),
      mapaOfertas(signal),
    ])
    return Promise.all(
      solicitudes.map(async (s) => {
        const oferta = ofertas.get(s.ofertaId)
        // Un fallo al leer el recibo no oculta la inscripcion: queda "—".
        const reciboNumero = await reciboInscripcion(s.id, signal).catch(() => undefined)
        return {
          id: s.id,
          materia: oferta?.nombre ?? s.ofertaId,
          comision: oferta?.codigo ?? s.ofertaId,
          estado: estadoUi({ estado: s.estado, canceladaAt: s.canceladaAt }),
          fechaEstado: s.canceladaAt ?? s.creadaAt,
          puedeCancelar: !s.canceladaAt,
          reciboNumero,
        }
      }),
    )
  },
  /**
   * POST /inscripcion/solicitudes. Idempotency-Key obligatorio (ver InscripcionController). 201 confirma, 202 espera.
   * Tras confirmar, lee el recibo de inscripcion. `materia`/`comision` los completa el llamador (el POST solo trae ofertaId).
   */
  inscribir: async (ofertaId: string, claveIdempotencia: string, carreraId?: string): Promise<InscripcionAlumno> => {
    let r: InscripcionRespuestaDto
    try {
      r = await peticion<InscripcionRespuestaDto>('/inscripcion/solicitudes', {
        metodo: 'POST',
        cuerpo: carreraId ? { ofertaId, carreraId } : { ofertaId },
        idempotencia: claveIdempotencia,
        conSesion: true,
      })
    } catch (error) {
      if (error instanceof ErrorApi && MENSAJE_INSCRIPCION[error.codigo]) {
        throw new ErrorApi(error.estado, error.codigo, MENSAJE_INSCRIPCION[error.codigo], error.reintentarEn, error.errores)
      }
      throw error
    }
    const enEspera = r.estado === 'EN_ESPERA'
    // El POST trae numeroRecibo (REC-AAAA-NNNNNN); si faltara, se lee el recibo de INSCRIPCION de la solicitud.
    const reciboNumero =
      r.numeroRecibo || (r.solicitudId && !enEspera ? await reciboInscripcion(r.solicitudId).catch(() => undefined) : undefined)
    return {
      id: r.solicitudId ?? `espera-${r.esperaId ?? ofertaId}`,
      materia: r.ofertaId,
      comision: r.ofertaId,
      estado: enEspera ? 'EN_ESPERA' : 'CONFIRMADA',
      fechaEstado: new Date().toISOString(),
      puedeCancelar: !enEspera || r.esperaId == null,
      reciboNumero,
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
