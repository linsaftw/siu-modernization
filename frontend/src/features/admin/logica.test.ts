import { describe, expect, it } from 'vitest'
import { claveIdempotencia, clavePeriodo, validarSalida } from './araucano'
import { conciliar, formatearMonto } from './pagos'
import { MINIMO_GRUPO, porcentajeDecimal, publicarAgregados } from './tablero'
import { simular, type Escenario } from './simulador'

describe('tablero: supresión de grupos pequeños (W02)', () => {
  it('suprime grupos bajo el mínimo sin publicar población ni porcentaje', () => {
    const [chico] = publicarAgregados([{ grupo: 'Sede Norte', poblacion: MINIMO_GRUPO - 1, retenidos: 2 }])
    expect(chico).toEqual({ grupo: 'Sede Norte', poblacion: null, retencionPct: null, suprimido: true })
  })

  it('publica exactamente en el umbral', () => {
    const [j] = publicarAgregados([{ grupo: 'Sede Sur', poblacion: MINIMO_GRUPO, retenidos: 4 }])
    expect(j.suprimido).toBe(false)
    expect(j.retencionPct).toBe('80,0')
  })

  it('redondea retención a un decimal con coma', () => {
    expect(porcentajeDecimal(2, 3)).toBe('66,7')
    expect(porcentajeDecimal(0, 0)).toBe('0,0')
  })

  it('rechaza agregados inconsistentes', () => {
    expect(() => publicarAgregados([{ grupo: 'X', poblacion: 3, retenidos: 4 }])).toThrow(RangeError)
  })

  it('muestra como suprimido el grupo que el backend envía sin cifras (poblacion y retenidos null)', () => {
    const [chico] = publicarAgregados([{ grupo: 'CAR-OPT', poblacion: null, retenidos: null, suprimido: true }])
    expect(chico).toEqual({ grupo: 'CAR-OPT', poblacion: null, retencionPct: null, suprimido: true })
  })
})

describe('simulador: horas, cobertura e incertidumbre (W03)', () => {
  const base: Escenario = {
    comisiones: [
      { id: 'c1', materia: 'Álgebra', horasSemana: 4, cupo: 40, alumnosMinimo: 10, alumnosMaximo: 20 },
      { id: 'c2', materia: 'Física', horasSemana: 6, cupo: 30, alumnosMinimo: 5, alumnosMaximo: 30 },
    ],
    horasNoDocentes: 2,
    horasContratadas: 10,
    horasActividadReportada: 8,
  }

  it('separa horas frente a alumnos, requeridas, contratadas y reportadas', () => {
    const r = simular(base)
    expect(r.horasFrenteAlumnos).toBe(10)
    expect(r.horasRequeridas).toBe(12)
    expect(r.horasContratadas).toBe(10)
    expect(r.horasActividadReportada).toBe(8)
  })

  it('calcula cobertura y advierte si no alcanza, sin emitir decisiones', () => {
    const r = simular(base)
    expect(r.coberturaContratadaPct).toBe('83,3 %')
    expect(r.advertencias.some((a) => a.includes('no cubren'))).toBe(true)
  })

  it('da rango de horas por alumno con incertidumbre', () => {
    const r = simular(base)
    // c1: 4/20=0,2 y 4/10=0,4 ; c2: 6/30=0,2 y 6/5=1,2 → mín 0,20 máx 1,20
    expect(r.horasPorAlumno).toEqual({ minimo: '0,20', maximo: '1,20' })
  })

  it('rechaza estimación que supera el cupo', () => {
    const malo: Escenario = {
      ...base,
      comisiones: [{ ...base.comisiones[0], alumnosMaximo: 41 }],
    }
    expect(() => simular(malo)).toThrow(RangeError)
  })
})

describe('araucano: validación de salida y claves (A01)', () => {
  const columnas = ['clave', 'titulo', 'cantidad']

  it('valida una salida correcta con BOM', () => {
    const r = validarSalida('﻿clave;titulo;cantidad\r\nT1;Lic;3\r\nT2;Prof;1\r\n', columnas)
    expect(r).toMatchObject({ filas: 2, columnas: 3, valido: true, duplicados: [] })
  })

  it('detecta encabezado, columnas faltantes, clave vacía y duplicados', () => {
    const r = validarSalida('clave;titulo\r\nT1;Lic\r\n;Prof;1\r\nT9;Lic;2\r\nT9;Lic;2\r\n', columnas)
    expect(r.valido).toBe(false)
    expect(r.errores.map((e) => e.linea)).toEqual([1, 2, 3])
    expect(r.duplicados).toEqual(['T9'])
  })

  it('detecta bytes de reemplazo (codificación no UTF-8)', () => {
    const r = validarSalida('clave;titulo;cantidad\r\nT�;Lic;1\r\n', columnas)
    expect(r.errores[0].linea).toBe(0)
  })

  it('valida período y arma clave idempotente estable', () => {
    expect(clavePeriodo('2027-1')).toBeNull()
    expect(clavePeriodo('2027-V')).toBeNull()
    expect(clavePeriodo('2027/1')).not.toBeNull()
    expect(claveIdempotencia('INST-DEMO', '2027-1')).toBe('araucano:INST-DEMO:2027-1')
  })
})

describe('pagos sandbox: conciliación (E01)', () => {
  it('concilia por referencia y detecta faltantes, diferencias y duplicados', () => {
    const r = conciliar(
      [
        { id: '1', referencia: 'R1', montoCentavos: 1000, moneda: 'USD', estado: 'confirmado' },
        { id: '2', referencia: 'R2', montoCentavos: 2500, moneda: 'USD', estado: 'confirmado' },
        { id: '3', referencia: 'R3', montoCentavos: 700, moneda: 'USD', estado: 'pendiente' },
        { id: '4', referencia: 'R4', montoCentavos: 400, moneda: 'USD', estado: 'confirmado' },
      ],
      [
        { referencia: 'R1', montoCentavos: 1000 },
        { referencia: 'R2', montoCentavos: 2400 },
        { referencia: 'R5', montoCentavos: 90 },
        { referencia: 'R5', montoCentavos: 10 },
      ],
    )
    expect(r.conciliadas).toEqual(['R1'])
    expect(r.diferenciasMonto).toEqual([{ referencia: 'R2', pasarelaCentavos: 2500, contableCentavos: 2400 }])
    expect(r.soloEnPasarela).toEqual(['R4'])
    expect(r.soloEnContabilidad).toEqual(['R5'])
    expect(r.referenciasDuplicadas).toEqual(['R5'])
  })

  it('formatea montos desde centavos enteros', () => {
    expect(formatearMonto(1050, 'USD')).toMatch(/10,50/)
  })
})
