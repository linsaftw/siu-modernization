// Reglas de validación de la preinscripción (G01). Funciones puras, sin DOM.
// Datos de ejemplo: todo el dominio se usa con datos sintéticos.

export type TipoDocumento = 'DNI' | 'PASAPORTE'

export type Turno = 'MANANA' | 'TARDE' | 'NOCHE' | 'DISTANCIA'

export const TURNOS: readonly Turno[] = ['MANANA', 'TARDE', 'NOCHE', 'DISTANCIA']

export interface DatosPreinscripcion {
  nombre: string
  apellido: string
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
  carreraId: string
  sede: string
  aceptaDatos: boolean
  aceptaVeracidad: boolean
}

export const DATOS_VACIOS: DatosPreinscripcion = {
  nombre: '',
  apellido: '',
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
  carreraId: '',
  sede: '',
  aceptaDatos: false,
  aceptaVeracidad: false,
}

export type CampoPreinscripcion = keyof DatosPreinscripcion

export type ErroresPreinscripcion = Partial<Record<CampoPreinscripcion, string>>

export interface PasoPreinscripcion {
  id: string
  titulo: string
  campos: CampoPreinscripcion[]
}

export const PASOS_PREINSCRIPCION: PasoPreinscripcion[] = [
  { id: 'personales', titulo: 'Datos personales', campos: ['nombre', 'apellido', 'tipoDocumento', 'numeroDocumento', 'fechaNacimiento'] },
  { id: 'contacto', titulo: 'Contacto', campos: ['correo', 'telefono'] },
  { id: 'carrera', titulo: 'Carrera y revisión', campos: ['carreraId', 'sede'] },
]

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const REGEX_SOLO_LETRAS = /^[\p{L}][\p{L}' .-]*$/u

/** Normaliza espacios: recorta y colapsa repetidos. */
export function normalizarTexto(valor: string): string {
  return valor.replace(/\s+/g, ' ').trim()
}

/** Solo dígitos, sin puntos ni espacios (los usuarios suelen escribir 12.345.678). */
export function normalizarDocumento(valor: string): string {
  return valor.replace(/[.\s-]/g, '')
}

function esFechaValida(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return false
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(Date.UTC(anio, mes - 1, dia))
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

/** Edad en años cumplidos a la fecha `hoy` (inyectable para tests). */
export function edadEnAnios(fechaIso: string, hoy: Date): number {
  const [anio, mes, dia] = fechaIso.split('-').map(Number)
  let edad = hoy.getUTCFullYear() - anio
  const cumplioEsteAnio =
    hoy.getUTCMonth() + 1 > mes || (hoy.getUTCMonth() + 1 === mes && hoy.getUTCDate() >= dia)
  if (!cumplioEsteAnio) edad -= 1
  return edad
}

export function validarCampo(
  campo: CampoPreinscripcion,
  datos: DatosPreinscripcion,
  hoy: Date = new Date(),
): string | undefined {
  switch (campo) {
    case 'nombre': {
      const v = normalizarTexto(datos.nombre)
      if (!v) return 'Ingresá tu nombre.'
      if (!REGEX_SOLO_LETRAS.test(v)) return 'El nombre solo puede tener letras, espacios, guiones o apóstrofes.'
      if (v.length > 60) return 'El nombre no puede superar los 60 caracteres.'
      return undefined
    }
    case 'apellido': {
      const v = normalizarTexto(datos.apellido)
      if (!v) return 'Ingresá tu apellido.'
      if (!REGEX_SOLO_LETRAS.test(v)) return 'El apellido solo puede tener letras, espacios, guiones o apóstrofes.'
      if (v.length > 60) return 'El apellido no puede superar los 60 caracteres.'
      return undefined
    }
    case 'tipoDocumento':
      return datos.tipoDocumento === 'DNI' || datos.tipoDocumento === 'PASAPORTE'
        ? undefined
        : 'Elegí un tipo de documento.'
    case 'numeroDocumento': {
      const v = normalizarDocumento(datos.numeroDocumento)
      if (!v) return 'Ingresá el número de documento.'
      if (datos.tipoDocumento === 'DNI') {
        if (!/^\d{7,8}$/.test(v)) return 'El DNI tiene entre 7 y 8 números, sin puntos.'
      } else if (!/^[A-Za-z0-9]{6,12}$/.test(v)) {
        return 'El pasaporte tiene entre 6 y 12 letras o números.'
      }
      return undefined
    }
    case 'fechaNacimiento': {
      if (!datos.fechaNacimiento) return 'Ingresá tu fecha de nacimiento.'
      if (!esFechaValida(datos.fechaNacimiento)) return 'La fecha no existe. Revisala con el formato día, mes y año.'
      const edad = edadEnAnios(datos.fechaNacimiento, hoy)
      if (edad < 14) return 'Para preinscribirte necesitás tener al menos 14 años.'
      if (edad > 120) return 'Revisá el año de nacimiento.'
      return undefined
    }
    case 'correo': {
      const v = normalizarTexto(datos.correo)
      if (!v) return 'Ingresá un correo electrónico.'
      if (!REGEX_CORREO.test(v)) return 'El correo no tiene un formato válido. Ejemplo: nombre@dominio.com.ar'
      return undefined
    }
    case 'telefono': {
      const v = datos.telefono.trim()
      if (!v) return undefined // opcional
      if (!/^\+?[\d\s()-]{6,20}$/.test(v)) return 'El teléfono solo puede tener números, espacios, guiones, paréntesis y un + inicial.'
      return undefined
    }
    case 'domicilioCalle': {
      const v = normalizarTexto(datos.domicilioCalle)
      if (!v) return 'Ingresá la calle de tu domicilio.'
      if (v.length > 120) return 'La calle no puede superar los 120 caracteres.'
      return undefined
    }
    case 'domicilioNumero': {
      const v = normalizarTexto(datos.domicilioNumero)
      if (!v) return 'Ingresá la altura o número del domicilio.'
      if (v.length > 10) return 'El número no puede superar los 10 caracteres.'
      return undefined
    }
    case 'localidad': {
      const v = normalizarTexto(datos.localidad)
      if (!v) return 'Ingresá tu localidad.'
      if (v.length > 80) return 'La localidad no puede superar los 80 caracteres.'
      return undefined
    }
    case 'codigoPostal': {
      const v = normalizarTexto(datos.codigoPostal).toUpperCase()
      if (!v) return 'Ingresá tu código postal.'
      // Mismo formato que el backend (ReglasCampos): letra opcional, 4 dígitos, hasta 3 letras finales.
      if (!/^[A-Z]?\d{4}[A-Z]{0,3}$/.test(v)) return 'El código postal tiene un formato inválido. Ejemplo: 1648 o C1648ABC.'
      return undefined
    }
    case 'turno':
      return (TURNOS as readonly string[]).includes(datos.turno) ? undefined : 'Elegí un turno.'
    case 'aceptaDatos':
      return datos.aceptaDatos ? undefined : 'Debés aceptar el tratamiento de tus datos para enviar.'
    case 'aceptaVeracidad':
      return datos.aceptaVeracidad ? undefined : 'Debés declarar que los datos son veraces para enviar.'
    case 'carreraId':
      return datos.carreraId ? undefined : 'Elegí la carrera a la que querés preinscribirte.'
    case 'sede':
      return datos.sede ? undefined : 'Elegí la sede.'
  }
}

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

export function validarTodo(datos: DatosPreinscripcion, hoy: Date = new Date()): ErroresPreinscripcion {
  const errores: ErroresPreinscripcion = {}
  for (const paso of PASOS_PREINSCRIPCION) {
    Object.assign(errores, validarPaso(paso, datos, hoy))
  }
  return errores
}

/** Devuelve los datos con los campos de texto normalizados, listos para enviar. */
export function normalizarDatos(datos: DatosPreinscripcion): DatosPreinscripcion {
  return {
    ...datos,
    nombre: normalizarTexto(datos.nombre),
    apellido: normalizarTexto(datos.apellido),
    numeroDocumento: normalizarDocumento(datos.numeroDocumento),
    correo: normalizarTexto(datos.correo).toLowerCase(),
    telefono: datos.telefono.trim(),
    domicilioCalle: normalizarTexto(datos.domicilioCalle),
    domicilioNumero: normalizarTexto(datos.domicilioNumero),
    localidad: normalizarTexto(datos.localidad),
    codigoPostal: normalizarTexto(datos.codigoPostal).toUpperCase(),
  }
}
