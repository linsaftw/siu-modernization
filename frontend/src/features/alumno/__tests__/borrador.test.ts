import { describe, expect, it } from 'vitest'
import {
  CLAVE_BORRADOR,
  descartarBorrador,
  guardarBorrador,
  leerBorrador,
  obtenerClaveIdempotencia,
  type AlmacenamientoLike,
} from '../dominio/borrador'
import { DATOS_VACIOS } from '../dominio/preinscripcion'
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

describe('borrador de preinscripción', () => {
  it('restaura campos y paso tras guardar, sin perder datos', () => {
    const almacen = almacenFalso()
    const datos = { ...DATOS_VACIOS, nombre: 'Lucía', sede: 'Centro' }
    guardarBorrador(almacen, datos, 2, new Date('2026-12-03T10:00:00Z'))
    const leido = leerBorrador(almacen)
    expect(leido?.paso).toBe(2)
    expect(leido?.datos).toEqual(datos)
  })

  it('completa campos faltantes de borradores de versiones previas', () => {
    const almacen = almacenFalso()
    almacen.setItem(
      CLAVE_BORRADOR,
      JSON.stringify({ version: 1, guardadoEn: '2026-12-03T10:00:00Z', paso: 0, datos: { nombre: 'Lucía' } }),
    )
    expect(leerBorrador(almacen)?.datos.apellido).toBe('')
  })

  it('descarta borradores corruptos sin lanzar error', () => {
    const almacen = almacenFalso()
    almacen.setItem(CLAVE_BORRADOR, '{no es json')
    expect(leerBorrador(almacen)).toBeNull()
    expect(almacen.datos.has(CLAVE_BORRADOR)).toBe(false)
  })

  it('borra el borrador al descartarlo', () => {
    const almacen = almacenFalso()
    guardarBorrador(almacen, DATOS_VACIOS, 0)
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
