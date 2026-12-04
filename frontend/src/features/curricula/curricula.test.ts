import { describe, expect, it } from 'vitest'
import {
  agruparPorAnio,
  marcarProgreso,
  planPreferido,
  requisitosDe,
  type CorrelatividadDto,
  type MateriaDto,
  type PlanDto,
} from './curricula'

function materia(id: number, codigo: string, anio: number, cuatrimestre: MateriaDto['cuatrimestre']): MateriaDto {
  return { id, planId: 1, codigo, nombre: `Materia ${codigo}`, anio, cuatrimestre, tipo: 'OBLIGATORIA', cargaHoraria: 64 }
}

describe('agruparPorAnio', () => {
  it('ordena por año, luego anuales primero, luego por cuatrimestre y código', () => {
    const grupos = agruparPorAnio([
      materia(3, 'B2', 1, 'C2'),
      materia(1, 'A1', 1, 'C1'),
      materia(4, 'Z0', 2, 'ANUAL'),
      materia(2, 'A0', 1, 'ANUAL'),
      materia(5, 'B1', 1, 'C2'),
    ])
    expect(grupos.map((g) => g.anio)).toEqual([1, 2])
    expect(grupos[0].materias.map((m) => m.codigo)).toEqual(['A0', 'A1', 'B1', 'B2'])
    expect(grupos[1].materias.map((m) => m.codigo)).toEqual(['Z0'])
  })

  it('no muta la lista de entrada', () => {
    const entrada = [materia(2, 'B', 1, 'C2'), materia(1, 'A', 1, 'C1')]
    agruparPorAnio(entrada)
    expect(entrada.map((m) => m.id)).toEqual([2, 1])
  })

  it('devuelve lista vacía sin materias', () => {
    expect(agruparPorAnio([])).toEqual([])
  })
})

describe('requisitosDe', () => {
  const correlativas: CorrelatividadDto[] = [
    { id: 1, materiaId: 10, requiereMateriaId: 1, tipo: 'REGULAR' },
    { id: 2, materiaId: 10, requiereMateriaId: 2, tipo: 'APROBADA' },
    { id: 3, materiaId: 11, requiereMateriaId: 1, tipo: 'APROBADA' },
  ]

  it('separa regulares y aprobadas de la materia pedida', () => {
    expect(requisitosDe(10, correlativas)).toEqual({ regulares: [1], aprobadas: [2] })
  })

  it('materia sin correlativas', () => {
    expect(requisitosDe(99, correlativas)).toEqual({ regulares: [], aprobadas: [] })
  })
})

describe('marcarProgreso', () => {
  const vacio = { regulares: new Set<number>(), aprobadas: new Set<number>() }

  it('aprobar una materia la regulariza también', () => {
    const r = marcarProgreso(vacio, 5, 'aprobada', true)
    expect([...r.regulares]).toEqual([5])
    expect([...r.aprobadas]).toEqual([5])
  })

  it('quitar la regularidad quita también la aprobación', () => {
    const previo = { regulares: new Set([5]), aprobadas: new Set([5]) }
    const r = marcarProgreso(previo, 5, 'regular', false)
    expect(r.regulares.has(5)).toBe(false)
    expect(r.aprobadas.has(5)).toBe(false)
  })

  it('quitar la aprobación deja la regularidad', () => {
    const previo = { regulares: new Set([5]), aprobadas: new Set([5]) }
    const r = marcarProgreso(previo, 5, 'aprobada', false)
    expect([...r.regulares]).toEqual([5])
    expect(r.aprobadas.size).toBe(0)
  })

  it('no muta el estado previo', () => {
    const previo = { regulares: new Set<number>(), aprobadas: new Set<number>() }
    marcarProgreso(previo, 1, 'regular', true)
    expect(previo.regulares.size).toBe(0)
  })
})

describe('planPreferido', () => {
  const base: Omit<PlanDto, 'id' | 'estado'> = {
    carreraId: 1,
    codigo: 'P',
    descripcion: '',
    vigenteDesde: '2020-01-01',
    cargaHorariaTotal: 0,
  }

  it('prefiere el plan vigente', () => {
    const planes: PlanDto[] = [
      { ...base, id: 1, estado: 'HISTORICO' },
      { ...base, id: 2, estado: 'VIGENTE' },
    ]
    expect(planPreferido(planes)?.id).toBe(2)
  })

  it('si no hay vigente usa el primero, y null si no hay planes', () => {
    expect(planPreferido([{ ...base, id: 7, estado: 'BORRADOR' }])?.id).toBe(7)
    expect(planPreferido([])).toBeNull()
  })
})
