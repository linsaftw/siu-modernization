import { describe, expect, it } from 'vitest'
import { ESCALA_DEMO, comparar, esAprobada, formatearNota, parsearNota } from '../dominio/notas'

describe('parsearNota', () => {
  it('acepta coma o punto y normaliza a la escala institucional', () => {
    expect(parsearNota('7,5')).toEqual({ ok: true, valor: '7.50' })
    expect(parsearNota('7.25')).toEqual({ ok: true, valor: '7.25' })
    expect(parsearNota(' 10 ')).toEqual({ ok: true, valor: '10.00' })
  })

  it('rechaza formatos inválidos, más decimales de los permitidos y fuera de rango', () => {
    expect(parsearNota('')).toMatchObject({ ok: false })
    expect(parsearNota('7,5a')).toMatchObject({ ok: false })
    expect(parsearNota('7,125')).toMatchObject({ ok: false, mensaje: expect.stringMatching(/2 decimales/) })
    expect(parsearNota('0,5')).toMatchObject({ ok: false })
    expect(parsearNota('10,01')).toMatchObject({ ok: false })
  })
})

describe('comparar y aprobación sin punto flotante', () => {
  it('compara decimales exactos', () => {
    expect(comparar('3.99', '4.00')).toBe(-1)
    expect(comparar('4.00', '4.00')).toBe(0)
    expect(comparar('10.00', '9.99')).toBe(1)
    expect(comparar('4.1', '4.10')).toBe(0)
  })

  it('aprueba desde la nota de corte, inclusive', () => {
    expect(esAprobada('4.00')).toBe(true)
    expect(esAprobada('3.99')).toBe(false)
  })
})

describe('formatearNota', () => {
  it('usa coma decimal con la escala institucional', () => {
    expect(formatearNota('7.5', ESCALA_DEMO)).toBe('7,50')
    expect(formatearNota('10.00')).toBe('10,00')
  })
})
