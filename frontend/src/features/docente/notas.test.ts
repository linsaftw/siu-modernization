import { describe, expect, it } from 'vitest'
import { aCsv, celdaCsv } from './csv'
import {
  escalar,
  estaAprobado,
  formatearCanonico,
  formatearParaMostrar,
  parsearCalificacion,
  resumenActa,
  validarCorreccion,
  type Escala,
} from './notas'

const escala: Escala = { minimo: 0, maximo: 10, decimales: 2, notaAprobacion: 4 }

describe('parsearCalificacion (G06 decimal exacto)', () => {
  it.each([
    ['7,5', '7.50'],
    ['7.50', '7.50'],
    ['10', '10.00'],
    ['0', '0.00'],
    ['  9,99 ', '9.99'],
  ])('acepta %s como %s', (entrada, esperado) => {
    expect(parsearCalificacion(entrada, escala)).toEqual({ ok: true, valor: esperado })
  })

  it('representa vacío como sin calificar, no como cero', () => {
    expect(parsearCalificacion('   ', escala)).toEqual({ ok: true, valor: null })
  })

  it('rechaza más decimales que la escala institucional', () => {
    const r = parsearCalificacion('7,555', escala)
    expect(r.ok).toBe(false)
  })

  it('rechaza fuera de rango en los bordes', () => {
    expect(parsearCalificacion('10,01', escala).ok).toBe(false)
    expect(parsearCalificacion('-1', escala).ok).toBe(false)
  })

  it('rechaza texto y notación científica', () => {
    expect(parsearCalificacion('siete', escala).ok).toBe(false)
    expect(parsearCalificacion('1e1', escala).ok).toBe(false)
  })

  it('no pierde precisión con valores que float redondearía mal', () => {
    // 0.1 + 0.2 en float no es exacto; aquí se trabaja con enteros escalados.
    expect(escalar('0.10', 2) + escalar('0.20', 2)).toBe(30n)
    expect(formatearCanonico(30n, 2)).toBe('0.30')
  })

  it('usa escala de decimales cero sin punto', () => {
    const entera = { ...escala, decimales: 0 }
    expect(parsearCalificacion('8', entera)).toEqual({ ok: true, valor: '8' })
    expect(parsearCalificacion('8,5', entera).ok).toBe(false)
  })
})

describe('aprobación y presentación', () => {
  it('compara contra la nota de aprobación con exactitud decimal', () => {
    expect(estaAprobado('4.00', escala)).toBe(true)
    expect(estaAprobado('3.99', escala)).toBe(false)
    expect(estaAprobado(null, escala)).toBe(null)
  })

  it('muestra con coma decimal', () => {
    expect(formatearParaMostrar('7.50')).toBe('7,50')
    expect(formatearParaMostrar(null)).toBe('')
  })
})

describe('corrección auditada', () => {
  it('no exige motivo al cargar una nota por primera vez', () => {
    expect(validarCorreccion({ anterior: null, nueva: '7.00', motivo: '' })).toEqual([])
  })

  it('exige motivo al cambiar una nota ya cargada', () => {
    expect(validarCorreccion({ anterior: '6.00', nueva: '7.00', motivo: 'corto' })).toHaveLength(1)
    expect(validarCorreccion({ anterior: '6.00', nueva: '7.00', motivo: 'Error de tipeo en el acta' })).toEqual([])
  })

  it('no exige motivo si la nota no cambia', () => {
    expect(validarCorreccion({ anterior: '6.00', nueva: '6.00', motivo: '' })).toEqual([])
  })
})

describe('resumen de acta', () => {
  it('cuenta cargadas, pendientes y aprobados', () => {
    const r = resumenActa(
      [{ calificacion: '7.00' }, { calificacion: '3.00' }, { calificacion: null }],
      escala,
    )
    expect(r).toEqual({ cargadas: 2, pendientes: 1, aprobados: 1, desaprobados: 1 })
  })
})

describe('CSV seguro (es-AR, separador ";")', () => {
  it('neutraliza fórmulas al inicio de celda', () => {
    expect(celdaCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(celdaCsv('+1')).toBe(`'+1`)
  })

  it('entrecomilla campos con separador, comillas o saltos', () => {
    expect(celdaCsv('a;b')).toBe('"a;b"')
    expect(celdaCsv('di "hola"')).toBe('"di ""hola"""')
  })

  it('arma encabezado y filas con fin de línea CRLF', () => {
    const csv = aCsv(
      [
        { clave: 'legajo', titulo: 'Legajo' },
        { clave: 'nota', titulo: 'Nota' },
      ],
      [{ legajo: 'SIN-0001', nota: '7,50' }, { legajo: 'SIN-0002', nota: null }],
    )
    expect(csv).toBe('Legajo;Nota\r\nSIN-0001;7,50\r\nSIN-0002;\r\n')
  })
})
