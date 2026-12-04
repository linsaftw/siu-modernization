import { describe, expect, it } from 'vitest'
import {
  DATOS_VACIOS,
  PASOS_PREINSCRIPCION,
  aCamposBackend,
  campoDesdeClaveBackend,
  desdeCamposBackend,
  edadEnAnios,
  indicePasoDesdeBackend,
  normalizarDatos,
  normalizarDocumento,
  primerPasoConErrores,
  validarCampo,
  validarPaso,
  validarTodo,
  type DatosPreinscripcion,
} from '../dominio/preinscripcion'

const HOY = new Date('2026-12-03T12:00:00Z')

function completos(extra: Partial<DatosPreinscripcion> = {}): DatosPreinscripcion {
  return {
    ...DATOS_VACIOS,
    carreraId: 'LIC-SIS',
    apellido: 'Gómez',
    nombre: 'María',
    tipoDocumento: 'DNI',
    numeroDocumento: '30.123.456',
    fechaNacimiento: '2005-06-15',
    correo: 'maria.gomez@ejemplo.com.ar',
    telefono: '+54 11 5555-0100',
    domicilioCalle: 'Av. Siempre Viva',
    domicilioNumero: '742',
    localidad: 'Villa Sintética',
    codigoPostal: 'C1648ABC',
    turno: 'TARDE',
    tituloSecundario: false,
    aceptaDatos: true,
    aceptaVeracidad: true,
    ...extra,
  }
}

describe('pasos de preinscripcion', () => {
  it('son cinco, en el orden del backend (PasoPreinscripcion.java)', () => {
    expect(PASOS_PREINSCRIPCION.map((p) => p.clave)).toEqual([
      'datos_personales',
      'contacto',
      'formacion',
      'documentacion',
      'revision',
    ])
  })

  it('cada campo de paso aparece una sola vez en el wizard', () => {
    const todos = PASOS_PREINSCRIPCION.flatMap((p) => p.campos)
    expect(new Set(todos).size).toBe(todos.length)
  })
})

describe('datos personales', () => {
  it('pide carrera, nombre, apellido, documento y fecha', () => {
    const errores = validarPaso(PASOS_PREINSCRIPCION[0], DATOS_VACIOS, HOY)
    expect(Object.keys(errores).sort()).toEqual(
      ['apellido', 'carreraId', 'fechaNacimiento', 'nombre', 'numeroDocumento'].sort(),
    )
  })

  it('acepta DNI con puntos y lo normaliza a solo digitos', () => {
    expect(validarCampo('numeroDocumento', completos({ numeroDocumento: '30.123.456' }), HOY)).toBeUndefined()
    expect(normalizarDocumento('30.123.456')).toBe('30123456')
  })

  it('rechaza DNI de 6 digitos y pasaporte fuera de 6 a 12 caracteres', () => {
    expect(validarCampo('numeroDocumento', completos({ numeroDocumento: '123456' }), HOY)).toMatch(/DNI/)
    expect(
      validarCampo('numeroDocumento', completos({ tipoDocumento: 'PASAPORTE', numeroDocumento: 'AB1' }), HOY),
    ).toMatch(/pasaporte/)
  })

  it('exige 16 anios cumplidos, como el backend', () => {
    expect(edadEnAnios('2010-12-04', HOY)).toBe(15)
    expect(validarCampo('fechaNacimiento', completos({ fechaNacimiento: '2010-12-04' }), HOY)).toMatch(/16 años/)
    expect(validarCampo('fechaNacimiento', completos({ fechaNacimiento: '2010-12-03' }), HOY)).toBeUndefined()
  })

  it('rechaza fechas futuras y fechas inexistentes', () => {
    expect(validarCampo('fechaNacimiento', completos({ fechaNacimiento: '2026-12-05' }), HOY)).toMatch(/futura/)
    expect(validarCampo('fechaNacimiento', completos({ fechaNacimiento: '2005-02-30' }), HOY)).toMatch(/no existe/)
  })
})

describe('contacto', () => {
  it('telefono es obligatorio (igual que el backend) y debe tener 6 a 15 digitos', () => {
    expect(validarCampo('telefono', completos({ telefono: '' }), HOY)).toMatch(/tel/i)
    expect(validarCampo('telefono', completos({ telefono: '12-34' }), HOY)).toMatch(/6 y 15/)
  })

  it('codigo postal admite 1648 y C1648ABC, y rechaza otros formatos', () => {
    expect(validarCampo('codigoPostal', completos({ codigoPostal: '1648' }), HOY)).toBeUndefined()
    expect(validarCampo('codigoPostal', completos({ codigoPostal: 'c1648abc' }), HOY)).toBeUndefined()
    expect(validarCampo('codigoPostal', completos({ codigoPostal: '16-48' }), HOY)).toMatch(/formato/)
  })

  it('valida el correo con el mismo patron que el backend', () => {
    expect(validarCampo('correo', completos({ correo: 'sin-arroba.com' }), HOY)).toMatch(/formato/)
    expect(validarCampo('correo', completos({ correo: 'ok@dominio.com.ar' }), HOY)).toBeUndefined()
  })
})

describe('formacion condicional', () => {
  it('sin titulo secundario respondido no deja avanzar', () => {
    expect(validarCampo('tituloSecundario', completos({ tituloSecundario: null }), HOY)).toMatch(/Indicá/)
  })

  it('con titulo, exige institucion y anio de egreso; sin titulo no los pide', () => {
    const con = completos({ tituloSecundario: true })
    expect(validarPaso(PASOS_PREINSCRIPCION[2], con, HOY)).toHaveProperty('institucionSecundaria')
    expect(validarPaso(PASOS_PREINSCRIPCION[2], con, HOY)).toHaveProperty('anioEgresoSecundario')
    expect(validarPaso(PASOS_PREINSCRIPCION[2], completos(), HOY)).toEqual({})
  })

  it('el anio de egreso debe estar entre 1950 y el anio actual', () => {
    const base = completos({ tituloSecundario: true, institucionSecundaria: 'Escuela Sintética' })
    expect(validarCampo('anioEgresoSecundario', { ...base, anioEgresoSecundario: '1900' }, HOY)).toMatch(/1950/)
    expect(validarCampo('anioEgresoSecundario', { ...base, anioEgresoSecundario: '2027' }, HOY)).toMatch(/2026/)
    expect(validarCampo('anioEgresoSecundario', { ...base, anioEgresoSecundario: '2019' }, HOY)).toBeUndefined()
  })
})

describe('documentacion', () => {
  it('las dos declaraciones son obligatorias para enviar', () => {
    const errores = validarPaso(PASOS_PREINSCRIPCION[3], completos({ aceptaDatos: false, aceptaVeracidad: false }), HOY)
    expect(Object.keys(errores).sort()).toEqual(['aceptaDatos', 'aceptaVeracidad'])
  })
})

describe('validacion total y navegacion', () => {
  it('un borrador completo no tiene errores y el paso revision no tiene campos', () => {
    expect(validarTodo(completos(), HOY)).toEqual({})
    expect(PASOS_PREINSCRIPCION[4].campos).toEqual([])
  })

  it('primerPasoConErrores devuelve el primer paso con problemas', () => {
    expect(primerPasoConErrores(completos({ correo: '' }), HOY)).toBe(1)
    expect(primerPasoConErrores(completos(), HOY)).toBe(-1)
  })

  it('al reanudar abre el paso siguiente al ultimo guardado, sin salirse del rango', () => {
    expect(indicePasoDesdeBackend(0)).toBe(0)
    expect(indicePasoDesdeBackend(2)).toBe(2)
    expect(indicePasoDesdeBackend(9)).toBe(4)
  })
})

describe('mapeo a campos del backend', () => {
  it('cada paso envia solo sus claves snake_case, sin carreraId', () => {
    const datos = completos({ tituloSecundario: true, institucionSecundaria: 'Escuela', anioEgresoSecundario: '2019' })
    expect(aCamposBackend(PASOS_PREINSCRIPCION[0], datos)).toEqual({
      apellido: 'Gómez',
      nombre: 'María',
      tipo_documento: 'DNI',
      numero_documento: '30123456',
      fecha_nacimiento: '2005-06-15',
    })
    expect(aCamposBackend(PASOS_PREINSCRIPCION[2], datos)).toEqual({
      turno: 'TARDE',
      titulo_secundario: true,
      institucion_secundaria: 'Escuela',
      anio_egreso_secundario: '2019',
    })
  })

  it('no manda titulo_secundario si todavia no fue respondido (el backend exige booleano)', () => {
    const campos = aCamposBackend(PASOS_PREINSCRIPCION[2], completos({ tituloSecundario: null }))
    expect(campos).not.toHaveProperty('titulo_secundario')
  })

  it('reconstruye los datos de UI desde el borrador remoto', () => {
    const datos = desdeCamposBackend({
      nombre: 'María',
      email: 'maria@ejemplo.com.ar',
      titulo_secundario: false,
      acepta_datos: true,
    })
    expect(datos).toEqual({
      nombre: 'María',
      correo: 'maria@ejemplo.com.ar',
      tituloSecundario: false,
      aceptaDatos: true,
    })
  })

  it('traduce errores 422 del backend a campos de UI', () => {
    expect(campoDesdeClaveBackend('email')).toBe('correo')
    expect(campoDesdeClaveBackend('numero_documento')).toBe('numeroDocumento')
    expect(campoDesdeClaveBackend('desconocido')).toBeUndefined()
  })

  it('normalizarDatos deja el correo en minusculas y sin espacios', () => {
    const n = normalizarDatos(completos({ correo: '  MARIA@Ejemplo.com  ' }))
    expect(n.correo).toBe('maria@ejemplo.com')
  })
})
