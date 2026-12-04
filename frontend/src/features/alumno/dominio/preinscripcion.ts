// Preinscripcion (G01): reglas de la UI, espejo de PasoPreinscripcion.java y ReglasCampos.java.
// Funciones puras, sin DOM ni red. Todo el dominio se usa con datos sinteticos.
//
// Pasos (mismo orden que el backend): datos_personales, contacto, formacion, documentacion, revision.
// La carrera (programa) se elige en datos_personales: el backend la recibe al abrir el borrador,
// no como campo de paso, asi que no viaja en el PUT de ningun paso.

export type TipoDocumento = 'DNI' | 'PASAPORTE'

export type Turno = 'MANANA' | 'TARDE' | 'NOCHE' | 'DISTANCIA'

export const TURNOS: readonly Turno[] = ['MANANA', 'TARDE', 'NOCHE', 'DISTANCIA']

// Mismos limites que ReglasCampos.java (EDAD_MINIMA, EDAD_MAXIMA, ANIO_MINIMO).
export const EDAD_MINIMA = 16
export const EDAD_MAXIMA = 110
export const ANIO_MINIMO_EGRESO = 1950

export interface DatosPreinscripcion {
  carreraId: string // codigo de carrera = programa del borrador (no es campo de paso)
  apellido: string
  nombre: string
  tipoDocumento: TipoDocumento
  numeroDocumento: string
  fechaNacimiento: string // AAAA-MM-DD
  correo: string
  telefono: string
  domicilioCalle: string
  domicilioNumero: string
  localidad: string
  codigoPostal: string
  turno: Turno | ''
  tituloSecundario: boolean | null // null = todavia no respondido
  institucionSecundaria: string
  anioEgresoSecundario: string
  aceptaDatos: boolean
  aceptaVeracidad: boolean
  observaciones: string
}

export const DATOS_VACIOS: DatosPreinscripcion = {
  carreraId: '',
  apellido: '',
  nombre: '',
  tipoDocumento: 'DNI',
  numeroDocumento: '',
  fechaNacimiento: '',
  correo: '',
  telefono: '',
  domicilioCalle: '',
  domicilioNumero: '',
  localidad: '',
  codigoPostal: '',
  turno: '',
  tituloSecundario: null,
  institucionSecundaria: '',
  anioEgresoSecundario: '',
  aceptaDatos: false,
  aceptaVeracidad: false,
  observaciones: '',
}

export type CampoPreinscripcion = keyof DatosPreinscripcion

export type ErroresPreinscripcion = Partial<Record<CampoPreinscripcion, string>>

export type ClavePaso = 'datos_personales' | 'contacto' | 'formacion' | 'documentacion' | 'revision'

export interface PasoPreinscripcion {
  clave: ClavePaso
  titulo: string
  campos: CampoPreinscripcion[]
}

export const PASOS_PREINSCRIPCION: readonly PasoPreinscripcion[] = [
  {
    clave: 'datos_personales',
    titulo: 'Datos personales',
    campos: ['carreraId', 'apellido', 'nombre', 'tipoDocumento', 'numeroDocumento', 'fechaNacimiento'],
  },
  {
    clave: 'contacto',
    titulo: 'Contacto y domicilio',
    campos: ['correo', 'telefono', 'domicilioCalle', 'domicilioNumero', 'localidad', 'codigoPostal'],
  },
  {
    clave: 'formacion',
    titulo: 'Formación',
    campos: ['turno', 'tituloSecundario', 'institucionSecundaria', 'anioEgresoSecundario'],
  },
  {
    clave: 'documentacion',
    titulo: 'Documentación y declaraciones',
    campos: ['aceptaDatos', 'aceptaVeracidad', 'observaciones'],
  },
  { clave: 'revision', titulo: 'Revisión y envío', campos: [] },
]

/** Indice del ultimo paso que se guarda (revision no tiene campos propios). */
export const ULTIMO_PASO_GUARDABLE = PASOS_PREINSCRIPCION.length - 2

// Campo de UI -> clave snake_case del backend (CampoPreinscripcion.java). carreraId no tiene clave.
const CLAVE_BACKEND: Partial<Record<CampoPreinscripcion, string>> = {
  apellido: 'apellido',
  nombre: 'nombre',
  tipoDocumento: 'tipo_documento',
  numeroDocumento: 'numero_documento',
  fechaNacimiento: 'fecha_nacimiento',
  correo: 'email',
  telefono: 'telefono',
  domicilioCalle: 'domicilio_calle',
  domicilioNumero: 'domicilio_numero',
  localidad: 'localidad',
  codigoPostal: 'codigo_postal',
  turno: 'turno',
  tituloSecundario: 'titulo_secundario',
  institucionSecundaria: 'institucion_secundaria',
  anioEgresoSecundario: 'anio_egreso_secundario',
  aceptaDatos: 'acepta_datos',
  aceptaVeracidad: 'acepta_veracidad',
  observaciones: 'observaciones',
}

const CLAVE_PASO_BACKEND: Record<ClavePaso, string> = {
  datos_personales: 'datos_personales',
  contacto: 'contacto',
  formacion: 'formacion',
  documentacion: 'documentacion',
  revision: 'revision',
}

const REGEX_NOMBRE = /^\p{L}[\p{L}'. -]*$/u
const REGEX_CORREO = /^[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.\p{L}{2,}$/u
const REGEX_TELEFONO = /^\+?[0-9 ()-]+$/
const REGEX_DNI = /^\d{7,8}$/
const REGEX_PASAPORTE = /^[A-Z0-9]{6,12}$/
const REGEX_CODIGO_POSTAL = /^[A-Z]?\d{4}[A-Z]{0,3}$/
const REGEX_ANIO = /^\d{4}$/

/** Normaliza espacios: recorta y colapsa repetidos. */
export function normalizarTexto(valor: string): string {
  return valor.replace(/\s+/g, ' ').trim()
}

/** Solo caracteres de documento, sin puntos, espacios ni guiones (12.345.678 -> 12345678). */
export function normalizarDocumento(valor: string): string {
  return valor.replace(/[.\s-]/g, '').toUpperCase()
}

function esFechaValida(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return false
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(Date.UTC(anio, mes - 1, dia))
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

/** Edad en anios cumplidos a la fecha `hoy` (inyectable para tests). */
export function edadEnAnios(fechaIso: string, hoy: Date): number {
  const [anio, mes, dia] = fechaIso.split('-').map(Number)
  let edad = hoy.getUTCFullYear() - anio
  const mesHoy = hoy.getUTCMonth() + 1
  const cumplioEsteAnio = mesHoy > mes || (mesHoy === mes && hoy.getUTCDate() >= dia)
  if (!cumplioEsteAnio) edad -= 1
  return edad
}

function mensajeTexto(valor: string, etiqueta: string, max: number): string | undefined {
  if (!valor) return `Ingresá ${etiqueta}.`
  if (valor.length > max) return `${capitalizar(etiqueta)} no puede superar los ${max} caracteres.`
  return undefined
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** Error de un campo, o undefined si es valido. `hoy` se inyecta para tests. */
export function validarCampo(
  campo: CampoPreinscripcion,
  datos: DatosPreinscripcion,
  hoy: Date = new Date(),
): string | undefined {
  switch (campo) {
    case 'carreraId':
      return datos.carreraId ? undefined : 'Elegí la carrera a la que querés preinscribirte.'
    case 'apellido': {
      const v = normalizarTexto(datos.apellido)
      const base = mensajeTexto(v, 'tu apellido', 60)
      if (base) return base
      return REGEX_NOMBRE.test(v) ? undefined : 'Usá solo letras, espacios, apóstrofo, punto o guion.'
    }
    case 'nombre': {
      const v = normalizarTexto(datos.nombre)
      const base = mensajeTexto(v, 'tu nombre', 60)
      if (base) return base
      return REGEX_NOMBRE.test(v) ? undefined : 'Usá solo letras, espacios, apóstrofo, punto o guion.'
    }
    case 'tipoDocumento':
      return datos.tipoDocumento === 'DNI' || datos.tipoDocumento === 'PASAPORTE'
        ? undefined
        : 'Elegí un tipo de documento.'
    case 'numeroDocumento': {
      const v = normalizarDocumento(datos.numeroDocumento)
      if (!v) return 'Ingresá el número de documento.'
      if (datos.tipoDocumento === 'DNI') {
        return REGEX_DNI.test(v) ? undefined : 'El DNI debe tener 7 u 8 números, sin puntos.'
      }
      return REGEX_PASAPORTE.test(v) ? undefined : 'El pasaporte debe tener entre 6 y 12 letras o números.'
    }
    case 'fechaNacimiento': {
      if (!datos.fechaNacimiento) return 'Ingresá tu fecha de nacimiento.'
      if (!esFechaValida(datos.fechaNacimiento)) return 'La fecha no existe. Revisala con día, mes y año.'
      const edad = edadEnAnios(datos.fechaNacimiento, hoy)
      if (edad < 0) return 'La fecha no puede ser futura.'
      if (edad < EDAD_MINIMA) return `Para preinscribirte necesitás tener al menos ${EDAD_MINIMA} años.`
      if (edad > EDAD_MAXIMA) return 'Revisá el año de nacimiento.'
      return undefined
    }
    case 'correo': {
      const v = normalizarTexto(datos.correo)
      if (!v) return 'Ingresá un correo electrónico.'
      if (v.length > 120) return 'El correo no puede superar los 120 caracteres.'
      return REGEX_CORREO.test(v) ? undefined : 'El correo no tiene un formato válido. Ejemplo: nombre@dominio.com.ar'
    }
    case 'telefono': {
      const v = datos.telefono.trim()
      if (!v) return 'Ingresá un teléfono de contacto.' // obligatorio en el backend (ReglasCampos)
      if (v.length > 20) return 'El teléfono no puede superar los 20 caracteres.'
      if (!REGEX_TELEFONO.test(v)) return 'El teléfono solo puede tener números, espacios, guiones, paréntesis y un + inicial.'
      const digitos = v.replace(/\D/g, '').length
      return digitos >= 6 && digitos <= 15 ? undefined : 'El teléfono debe tener entre 6 y 15 números.'
    }
    case 'domicilioCalle':
      return mensajeTexto(normalizarTexto(datos.domicilioCalle), 'la calle de tu domicilio', 120)
    case 'domicilioNumero':
      return mensajeTexto(normalizarTexto(datos.domicilioNumero), 'la altura o número del domicilio', 10)
    case 'localidad':
      return mensajeTexto(normalizarTexto(datos.localidad), 'tu localidad', 80)
    case 'codigoPostal': {
      const v = normalizarTexto(datos.codigoPostal).toUpperCase()
      if (!v) return 'Ingresá tu código postal.'
      if (v.length > 8) return 'El código postal no puede superar los 8 caracteres.'
      return REGEX_CODIGO_POSTAL.test(v) ? undefined : 'El código postal tiene un formato inválido. Ejemplo: 1648 o C1648ABC.'
    }
    case 'turno':
      return (TURNOS as readonly string[]).includes(datos.turno) ? undefined : 'Elegí un turno.'
    case 'tituloSecundario':
      return datos.tituloSecundario === null ? 'Indicá si tenés título secundario.' : undefined
    case 'institucionSecundaria': {
      if (datos.tituloSecundario !== true) return undefined
      return mensajeTexto(normalizarTexto(datos.institucionSecundaria), 'la institución del secundario', 120)
    }
    case 'anioEgresoSecundario': {
      if (datos.tituloSecundario !== true) return undefined
      const v = datos.anioEgresoSecundario.trim()
      if (!v) return 'Ingresá el año de egreso del secundario.'
      if (!REGEX_ANIO.test(v)) return 'Ingresá un año de 4 dígitos.'
      const maximo = hoy.getUTCFullYear()
      const anio = Number(v)
      return anio >= ANIO_MINIMO_EGRESO && anio <= maximo
        ? undefined
        : `El año debe estar entre ${ANIO_MINIMO_EGRESO} y ${maximo}.`
    }
    case 'aceptaDatos':
      return datos.aceptaDatos ? undefined : 'Debés aceptar el tratamiento de tus datos para enviar.'
    case 'aceptaVeracidad':
      return datos.aceptaVeracidad ? undefined : 'Debés declarar que los datos son veraces para enviar.'
    case 'observaciones': {
      const v = datos.observaciones.trim()
      return v.length > 500 ? 'Las observaciones no pueden superar los 500 caracteres.' : undefined
    }
  }
}

/** Errores de los campos de un paso. Revision no tiene campos: devuelve {}. */
export function validarPaso(
  paso: PasoPreinscripcion,
  datos: DatosPreinscripcion,
  hoy: Date = new Date(),
): ErroresPreinscripcion {
  const errores: ErroresPreinscripcion = {}
  for (const campo of paso.campos) {
    const mensaje = validarCampo(campo, datos, hoy)
    if (mensaje) errores[campo] = mensaje
  }
  return errores
}

/** Errores de todos los pasos que se completan antes del envio. */
export function validarTodo(datos: DatosPreinscripcion, hoy: Date = new Date()): ErroresPreinscripcion {
  const errores: ErroresPreinscripcion = {}
  for (const paso of PASOS_PREINSCRIPCION) {
    Object.assign(errores, validarPaso(paso, datos, hoy))
  }
  return errores
}

/** Indice (0-based) del primer paso con errores, o -1 si todos estan bien. */
export function primerPasoConErrores(datos: DatosPreinscripcion, hoy: Date = new Date()): number {
  return PASOS_PREINSCRIPCION.findIndex((paso) => Object.keys(validarPaso(paso, datos, hoy)).length > 0)
}

/** Paso a mostrar al reanudar: pasoActual del backend es el ultimo paso guardado, asi que se abre el siguiente. */
export function indicePasoDesdeBackend(pasoActual: number): number {
  return Math.max(0, Math.min(pasoActual, PASOS_PREINSCRIPCION.length - 1))
}

/** Clave de paso del backend para el PUT /pasos/{paso}. */
export function clavePasoBackend(paso: ClavePaso): string {
  return CLAVE_PASO_BACKEND[paso]
}

/** Valores de un paso listos para el PUT. Sin carreraId; sin titulo_secundario si todavia no se respondio. */
export function aCamposBackend(paso: PasoPreinscripcion, datos: DatosPreinscripcion): Record<string, string | boolean> {
  const campos: Record<string, string | boolean> = {}
  for (const campo of paso.campos) {
    const clave = CLAVE_BACKEND[campo]
    if (!clave) continue
    const valor = valorParaBackend(campo, datos)
    if (valor !== undefined) campos[clave] = valor
  }
  return campos
}

function valorParaBackend(campo: CampoPreinscripcion, datos: DatosPreinscripcion): string | boolean | undefined {
  switch (campo) {
    case 'tituloSecundario':
      return datos.tituloSecundario ?? undefined
    case 'aceptaDatos':
      return datos.aceptaDatos
    case 'aceptaVeracidad':
      return datos.aceptaVeracidad
    case 'numeroDocumento':
      return normalizarDocumento(datos.numeroDocumento)
    case 'correo':
      return normalizarTexto(datos.correo).toLowerCase()
    case 'telefono':
      return datos.telefono.trim()
    case 'codigoPostal':
      return normalizarTexto(datos.codigoPostal).toUpperCase()
    case 'observaciones':
      return datos.observaciones.trim()
    case 'carreraId':
      return undefined
    default: {
      const texto = String(datos[campo] ?? '')
      return normalizarTexto(texto)
    }
  }
}

/** Datos de UI a partir de los campos del borrador del backend (claves snake_case). */
export function desdeCamposBackend(campos: Record<string, unknown>): Partial<DatosPreinscripcion> {
  const datos: Record<string, unknown> = {}
  for (const [campo, clave] of Object.entries(CLAVE_BACKEND) as [CampoPreinscripcion, string][]) {
    const valor = campos[clave]
    if (valor === undefined || valor === null) continue
    if (campo === 'tituloSecundario') {
      datos[campo] = valor === true
    } else if (campo === 'aceptaDatos' || campo === 'aceptaVeracidad') {
      datos[campo] = valor === true
    } else {
      datos[campo] = String(valor)
    }
  }
  return datos as Partial<DatosPreinscripcion>
}

/** Campo de UI correspondiente a una clave de error del backend (para mostrar errores 422 en el campo). */
export function campoDesdeClaveBackend(clave: string): CampoPreinscripcion | undefined {
  return (Object.entries(CLAVE_BACKEND) as [CampoPreinscripcion, string][]).find(([, c]) => c === clave)?.[0]
}

/** Datos con los campos de texto normalizados, listos para enviar. */
export function normalizarDatos(datos: DatosPreinscripcion): DatosPreinscripcion {
  return {
    ...datos,
    apellido: normalizarTexto(datos.apellido),
    nombre: normalizarTexto(datos.nombre),
    numeroDocumento: normalizarDocumento(datos.numeroDocumento),
    correo: normalizarTexto(datos.correo).toLowerCase(),
    telefono: datos.telefono.trim(),
    domicilioCalle: normalizarTexto(datos.domicilioCalle),
    domicilioNumero: normalizarTexto(datos.domicilioNumero),
    localidad: normalizarTexto(datos.localidad),
    codigoPostal: normalizarTexto(datos.codigoPostal).toUpperCase(),
    institucionSecundaria: normalizarTexto(datos.institucionSecundaria),
    anioEgresoSecundario: datos.anioEgresoSecundario.trim(),
    observaciones: datos.observaciones.trim(),
  }
}
