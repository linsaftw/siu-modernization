import { describe, expect, it } from 'vitest'
import {
  cuarentenaPorMotivo,
  porcentajeDelTotal,
  textoCelda,
  validarCantidad,
  validarInstitucion,
  validarPeriodo,
  validarSemilla,
  type RegistroCuarentena,
} from './interop'

describe('validarInstitucion', () => {
  it('acepta códigos numéricos de 4 a 8 dígitos', () => {
    expect(validarInstitucion('1234')).toBeNull()
    expect(validarInstitucion(' 12345678 ')).toBeNull()
  })

  it('rechaza letras, longitud fuera de rango y vacío', () => {
    expect(validarInstitucion('INST-DEMO')).not.toBeNull()
    expect(validarInstitucion('123')).not.toBeNull()
    expect(validarInstitucion('123456789')).not.toBeNull()
    expect(validarInstitucion('')).not.toBeNull()
  })
})

describe('validarPeriodo y validarCantidad', () => {
  it('periodo es un año entre 2000 y 2100', () => {
    expect(validarPeriodo('2027')).toBeNull()
    expect(validarPeriodo('1999')).not.toBeNull()
    expect(validarPeriodo('2101')).not.toBeNull()
    expect(validarPeriodo('2027-1')).not.toBeNull()
  })

  it('cantidad es un entero entre 1 y 5000', () => {
    expect(validarCantidad('1')).toBeNull()
    expect(validarCantidad('5000')).toBeNull()
    expect(validarCantidad('0')).not.toBeNull()
    expect(validarCantidad('5001')).not.toBeNull()
    expect(validarCantidad('12.5')).not.toBeNull()
  })
})

describe('validarSemilla', () => {
  it('es opcional', () => {
    expect(validarSemilla('')).toBeNull()
    expect(validarSemilla('2027')).toBeNull()
    expect(validarSemilla('abc')).not.toBeNull()
  })
})

describe('porcentajeDelTotal', () => {
  it('usa coma decimal con un decimal', () => {
    expect(porcentajeDelTotal(1, 3)).toBe('33,3')
    expect(porcentajeDelTotal(0, 0)).toBe('0,0')
  })
})

describe('cuarentenaPorMotivo', () => {
  const reg = (id: number, motivo: string): RegistroCuarentena => ({
    id,
    linea: id,
    tipo: 'ALUMNO',
    motivo,
    campos: {},
  })

  it('cuenta por motivo, de mayor a menor', () => {
    const conteo = cuarentenaPorMotivo([reg(1, 'DNI'), reg(2, 'FECHA'), reg(3, 'DNI'), reg(4, 'DNI')])
    expect(conteo).toEqual([
      { motivo: 'DNI', cantidad: 3 },
      { motivo: 'FECHA', cantidad: 1 },
    ])
  })

  it('lista vacía sin registros', () => {
    expect(cuarentenaPorMotivo([])).toEqual([])
  })
})

describe('textoCelda', () => {
  it('oculta valores suprimidos', () => {
    expect(textoCelda({ clave: 'ALUMNO', valor: null, suprimido: true }, 5)).toBe('menos de 5')
    expect(textoCelda({ clave: 'ALUMNO', valor: 12, suprimido: false }, 5)).toBe('12')
  })
})
