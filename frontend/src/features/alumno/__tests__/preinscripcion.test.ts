import { describe, expect, it } from 'vitest'
import {
  DATOS_VACIOS,
  PASOS_PREINSCRIPCION,
  edadEnAnios,
  normalizarDatos,
  validarCampo,
  validarPaso,
  validarTodo,
  type DatosPreinscripcion,
} from '../dominio/preinscripcion'

const HOY = new Date(Date.UTC(2026, 11, 3))

const VALIDOS: DatosPreinscripcion = {
  nombre: 'Lucía',
  apellido: 'Gómez Pérez',
  tipoDocumento: 'DNI',
  numeroDocumento: '30.123.456',
  fechaNacimiento: '2004-05-17',
  correo: 'lucia.demo@ejemplo.com.ar',
  telefono: '+54 11 5555-0100',
  carreraId: 'lic-sistemas',
  sede: 'Centro',
}

describe('edadEnAnios', () => {
  it('no cuenta el año si el cumpleaños no llegó todavía', () => {
    expect(edadEnAnios('2012-12-04', HOY)).toBe(13)
    expect(edadEnAnios('2012-12-03', HOY)).toBe(14)
  })
})

describe('validarCampo', () => {
  it('acepta datos sintéticos válidos', () => {
    expect(validarTodo(VALIDOS, HOY)).toEqual({})
  })

  it('pide nombre y apellido y rechaza números', () => {
    expect(validarCampo('nombre', { ...VALIDOS, nombre: '   ' }, HOY)).toBe('Ingresá tu nombre.')
    expect(validarCampo('apellido', { ...VALIDOS, apellido: 'Pérez 2' }, HOY)).toMatch(/solo puede tener letras/)
  })

  it('valida DNI de 7 u 8 dígitos sin puntos, normalizando separadores', () => {
    expect(validarCampo('numeroDocumento', { ...VALIDOS, numeroDocumento: '30.123.456' }, HOY)).toBeUndefined()
    expect(validarCampo('numeroDocumento', { ...VALIDOS, numeroDocumento: '123456' }, HOY)).toMatch(/entre 7 y 8/)
    expect(validarCampo('numeroDocumento', { ...VALIDOS, numeroDocumento: '' }, HOY)).toMatch(/Ingresá/)
  })

  it('valida pasaporte alfanumérico de 6 a 12 caracteres', () => {
    const pasaporte = { ...VALIDOS, tipoDocumento: 'PASAPORTE' as const }
    expect(validarCampo('numeroDocumento', { ...pasaporte, numeroDocumento: 'AB123456' }, HOY)).toBeUndefined()
    expect(validarCampo('numeroDocumento', { ...pasaporte, numeroDocumento: 'AB-1' }, HOY)).toMatch(/entre 6 y 12/)
  })

  it('rechaza fechas inexistentes y menores de 14 años', () => {
    expect(validarCampo('fechaNacimiento', { ...VALIDOS, fechaNacimiento: '2003-02-30' }, HOY)).toMatch(/no existe/)
    expect(validarCampo('fechaNacimiento', { ...VALIDOS, fechaNacimiento: '2020-01-01' }, HOY)).toMatch(/14 años/)
    expect(validarCampo('fechaNacimiento', { ...VALIDOS, fechaNacimiento: '' }, HOY)).toMatch(/Ingresá/)
  })

  it('valida correo y deja el teléfono como opcional', () => {
    expect(validarCampo('correo', { ...VALIDOS, correo: 'sin-arroba' }, HOY)).toMatch(/formato válido/)
    expect(validarCampo('telefono', { ...VALIDOS, telefono: '' }, HOY)).toBeUndefined()
    expect(validarCampo('telefono', { ...VALIDOS, telefono: 'abc' }, HOY)).toMatch(/solo puede tener/)
  })

  it('exige carrera y sede', () => {
    expect(validarCampo('carreraId', { ...VALIDOS, carreraId: '' }, HOY)).toMatch(/Elegí la carrera/)
    expect(validarCampo('sede', { ...VALIDOS, sede: '' }, HOY)).toMatch(/Elegí la sede/)
  })
})

describe('validarPaso', () => {
  it('sólo reporta errores de los campos del paso actual', () => {
    const errores = validarPaso(PASOS_PREINSCRIPCION[1], { ...DATOS_VACIOS }, HOY)
    expect(Object.keys(errores)).toEqual(['correo'])
  })
})

describe('normalizarDatos', () => {
  it('recorta espacios, quita separadores del documento y pasa el correo a minúsculas', () => {
    const normalizado = normalizarDatos({
      ...VALIDOS,
      nombre: '  Lucía   ',
      correo: ' Lucia.Demo@Ejemplo.com.ar ',
      numeroDocumento: '30.123.456',
    })
    expect(normalizado.nombre).toBe('Lucía')
    expect(normalizado.correo).toBe('lucia.demo@ejemplo.com.ar')
    expect(normalizado.numeroDocumento).toBe('30123456')
  })
})
