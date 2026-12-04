import { describe, expect, it } from 'vitest'
import {
  CLAVE_BORRADOR,
  CLAVE_BORRADOR_LEGADO,
  descartarBorrador,
  guardarBorrador,
  leerBorrador,
  obtenerClaveIdempotencia,
  type AlmacenamientoLike,
} from '../dominio/borrador'
import { claveValida, evaluarClave } from '../dominio/clave'

function almacenFalso(): AlmacenamientoLike & { datos: Map<string, string> } {
  const datos = new Map<string, string>()
  return {
    datos,
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => void datos.set(k, v),
    removeItem: (k) => void datos.delete(k),
  }
}

describe('referencia de borrador de preinscripción (sin PII)', () => {
  it('restaura paso e id de borrador tras guardar', () => {
    const almacen = almacenFalso()
    guardarBorrador(almacen, 2, 'b-123', new Date('2026-12-03T10:00:00Z'))
    const leido = leerBorrador(almacen)
    expect(leido?.paso).toBe(2)
    expect(leido?.borradorId).toBe('b-123')
  })

  it('no escribe datos personales en localStorage', () => {
    const almacen = almacenFalso()
    guardarBorrador(almacen, 0, null)
    const crudo = almacen.getItem(CLAVE_BORRADOR) ?? ''
    expect(crudo).not.toMatch(/documento|nacimiento|correo|nombre|apellido|telefono/i)
    expect(JSON.parse(crudo)).not.toHaveProperty('datos')
  })

  it('purga la clave de la versión 1 que guardaba datos personales', () => {
    const almacen = almacenFalso()
    almacen.setItem(
      CLAVE_BORRADOR_LEGADO,
      JSON.stringify({ version: 1, guardadoEn: '2026-12-03T10:00:00Z', paso: 0, datos: { correo: 'x@y.com' } }),
    )
    expect(leerBorrador(almacen)).toBeNull()
    expect(almacen.datos.has(CLAVE_BORRADOR_LEGADO)).toBe(false)
  })

  it('descarta referencias corruptas o con forma incorrecta sin lanzar error', () => {
    const almacen = almacenFalso()
    almacen.setItem(CLAVE_BORRADOR, '{no es json')
    expect(leerBorrador(almacen)).toBeNull()
    expect(almacen.datos.has(CLAVE_BORRADOR)).toBe(false)
    almacen.setItem(CLAVE_BORRADOR, JSON.stringify({ version: 2, guardadoEn: 'x', paso: 0, borradorId: null, datos: {} }))
    expect(leerBorrador(almacen)).toBeNull()
  })

  it('borra la referencia al descartarla', () => {
    const almacen = almacenFalso()
    guardarBorrador(almacen, 0, 'b-1')
    descartarBorrador(almacen)
    expect(leerBorrador(almacen)).toBeNull()
  })
})

describe('clave de idempotencia', () => {
  it('reutiliza la misma clave en reintentos del mismo envío', () => {
    const almacen = almacenFalso()
    let n = 0
    const generar = () => `clave-${++n}`
    expect(obtenerClaveIdempotencia(almacen, generar)).toBe('clave-1')
    expect(obtenerClaveIdempotencia(almacen, generar)).toBe('clave-1')
    expect(n).toBe(1)
  })
})

describe('reglas de clave de recuperación', () => {
  it('exige longitud, mayúscula, minúscula y número', () => {
    expect(claveValida('corta1A')).toBe(false)
    expect(claveValida('todo-minuscula-123')).toBe(false)
    expect(claveValida('Clave-De-Prueba-2027')).toBe(true)
  })

  it('no admite una clave igual al documento o correo', () => {
    const reglas = evaluarClave('Demo-30123456-A', '30123456')
    expect(reglas.find((r) => r.id === 'distinta-documento')?.cumple).toBe(true)
    expect(claveValida('Clave-De-Prueba-2027', 'clave-de-prueba-2027')).toBe(false)
  })
})
