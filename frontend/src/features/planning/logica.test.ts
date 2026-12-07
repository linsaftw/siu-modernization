import { describe, expect, it } from 'vitest'
import {
  calcularRetencion,
  escaparHtml,
  esObsoleto,
  filtrarIndicadores,
  hashCSV,
  informeACSV,
  K_SUPRESION,
  medirTiempoNeto,
  parsearCohorteCSV,
  suprimirCeldas,
} from './logica'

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

  it('suprime en el export los grupos con n < 5', () => {
    const csv = informeACSV([
      {
        nombre: 'MAT',
        valor: 'n=3',
        estado: 'PARCIAL',
        linaje: { metrica: 'x', fuente: 'f', regla: 'r' },
        n: 3,
      },
    ])
    expect(csv).toContain('"SUPRIMIDO (k<5)"')
    expect(csv).not.toContain('n=3')
  })
})

describe('detección de duplicados en CSV', () => {
  it('descarta duplicados idénticos y cuenta cuántos se descartaron', () => {
    const r = parsearCohorteCSV('cohorte,estudiante,retenido\n2027,E1,SI\n2027,E1,SI\n2027,E2,NO\n')
    expect(r.errores).toEqual([])
    expect(r.filas).toHaveLength(2)
    expect(r.duplicados).toBe(1)
  })

  it('rechaza el duplicado conflictivo', () => {
    const r = parsearCohorteCSV('cohorte,estudiante,retenido\n2027,E1,SI\n2027,E1,NO\n')
    expect(r.duplicados).toBe(0)
    expect(r.errores[0]).toContain('duplicado')
    expect(r.filas).toHaveLength(1)
  })
})

describe('supresión y filtros de indicadores', () => {
  it('aplica k<5 y supresión complementaria con un solo grupo suprimido', () => {
    const celdas = suprimirCeldas([
      { etiqueta: 'MAT', n: 3 },
      { etiqueta: 'DER', n: 12 },
      { etiqueta: 'PSI', n: 8 },
    ])
    expect(celdas.map((c) => c.motivo)).toEqual(['PRIMARIA', 'PUBLICADA', 'COMPLEMENTARIA'])
    expect(celdas[0]?.n).toBeNull()
    expect(celdas[1]?.n).toBe(12)
    expect(celdas[2]?.n).toBeNull()
    expect(K_SUPRESION).toBe(5)
  })

  it('filtra primero y suprime después sobre el grupo filtrado', () => {
    const grupos = [
      { etiqueta: 'MAT', n: 3 },
      { etiqueta: 'DER', n: 12 },
    ]
    expect(filtrarIndicadores({ carrera: 'MAT' }, grupos)[0]?.motivo).toBe('PRIMARIA')
    expect(filtrarIndicadores({ carrera: '' }, grupos)).toHaveLength(2)
  })
})

describe('evidencias de revisión y fecha', () => {
  it('escapa HTML del contenido hostil', () => {
    expect(escaparHtml(`<script>alert('x')</script>`)).toBe('&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;')
  })

  it('marca como stale solo cuando se supera stale_after_days', () => {
    expect(esObsoleto('2026-12-07', '2026-10-01', 30)).toBe(true)
    expect(esObsoleto('2026-12-07', '2026-12-01', 30)).toBe(false)
  })

  it('calcula hash SHA-256 del CSV exportado', async () => {
    const hash = await hashCSV('a,b\n1,2\n')
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(await hashCSV('a,b\n1,2\n')).toBe(hash)
    expect(await hashCSV('a,b\n1,3\n')).not.toBe(hash)
  })
})
