import { describe, expect, it } from 'vitest'
import { calcularRetencion, informeACSV, medirTiempoNeto, parsearCohorteCSV } from './logica'

describe('parsearCohorteCSV', () => {
  it('acepta coma y punto y coma y marca vacios como desconocidos', () => {
    const r = parsearCohorteCSV('cohorte,estudiante,retenido\n2027,E1,SI\n2027,E2,\n')
    expect(r.errores).toEqual([])
    expect(r.filas.map((f) => f.retenido)).toEqual(['SI', ''])
    const s = parsearCohorteCSV('cohorte;estudiante;retenido\n2027;E1;NO')
    expect(s.filas).toHaveLength(1)
  })

  it('reporta columnas faltantes y valores no reconocidos', () => {
    expect(parsearCohorteCSV('cohorte,estudiante\n').errores[0]).toContain('retenido')
    expect(parsearCohorteCSV('cohorte,estudiante,retenido\n2027,E1,QUIZAS').errores).toHaveLength(1)
  })
})

describe('calcularRetencion', () => {
  it('calcula 72/100 cuando todas las filas son conocidas', () => {
    const filas = [
      ...Array.from({ length: 72 }, (_, i) => ({ cohorte: '2027', estudiante: `A${i}`, retenido: 'SI' as const })),
      ...Array.from({ length: 28 }, (_, i) => ({ cohorte: '2027', estudiante: `B${i}`, retenido: 'NO' as const })),
    ]
    const r = calcularRetencion(filas)
    expect(r.fraccion).toBe('72/100')
    expect(r.porcentaje).toBe(72)
    expect(r.estado).toBe('OK')
  })

  it('excluye vacios y marca PARCIAL; sin datos queda UNKNOWN', () => {
    const r = calcularRetencion([
      { cohorte: '2027', estudiante: 'A', retenido: 'SI' },
      { cohorte: '2027', estudiante: 'B', retenido: '' },
    ])
    expect(r.porcentaje).toBe(100)
    expect(r.desconocidos).toBe(1)
    expect(r.estado).toBe('PARCIAL')
    const vacio = calcularRetencion([{ cohorte: '2027', estudiante: 'C', retenido: '' }])
    expect(vacio.estado).toBe('UNKNOWN')
    expect(vacio.porcentaje).toBeNull()
  })
})

describe('medirTiempoNeto', () => {
  it('neto = real - retrabajo; ahorro = base - neto', () => {
    const r = medirTiempoNeto(120, 90, 10)
    expect(r.neto).toBe(80)
    expect(r.ahorro).toBe(40)
    expect(r.ahorroPct).toBe(33.3)
  })

  it('rechaza retrabajo mayor al tiempo real y valores negativos', () => {
    expect(() => medirTiempoNeto(10, 5, 6)).toThrow(RangeError)
    expect(() => medirTiempoNeto(-1, 5, 0)).toThrow(RangeError)
  })
})

describe('informeACSV', () => {
  it('escapa comillas y comienza con cabecera', () => {
    const csv = informeACSV([
      { nombre: 'x"y', valor: '1', estado: 'OK', linaje: { metrica: 'x', fuente: 'f', regla: 'r' } },
    ])
    expect(csv.split('\n')[0]).toBe('"metrica","valor","estado","fuente","regla"')
    expect(csv).toContain('"x""y"')
  })
})
