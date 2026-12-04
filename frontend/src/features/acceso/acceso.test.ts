import { describe, expect, it } from 'vitest'
import { configuracionAcceso, puedeUsar } from './configuracion'
import { navegacionPublica, itemsPorRol } from './navegacion'
import { hrefRuta, rutaDesdePathname } from './rutas'
import { MARCA_DEMO, crearMarca } from '../../ui'

describe('rutas con base path', () => {
  it('sin base: la ruta es el pathname sin barra final', () => {
    expect(rutaDesdePathname('/notas/', '/')).toBe('/notas')
    expect(rutaDesdePathname('/', '/')).toBe('/')
  })
  it('con subruta: quita la base y compara por ruta logica', () => {
    expect(rutaDesdePathname('/campus/notas', '/campus/')).toBe('/notas')
    expect(rutaDesdePathname('/campus', '/campus/')).toBe('/')
    expect(rutaDesdePathname('/campusextra/notas', '/campus/')).toBe('/campusextra/notas')
  })
  it('href aplica la base sin duplicar barras', () => {
    expect(hrefRuta('/notas', '/campus/')).toBe('/campus/notas')
    expect(hrefRuta('/', '/campus/')).toBe('/campus/')
    expect(hrefRuta('/', '/')).toBe('/')
  })
})

describe('navegacion por marca y rol', () => {
  it('la marca demo expone preinscripcion, inscripcion y notas', () => {
    const hrefs = navegacionPublica('/', MARCA_DEMO).map((e) => e.href)
    expect(hrefs).toEqual(['/', '/preinscripcion', '/inscripcion', '/notas', '/ingresar'])
  })
  it('una institucion sin capacidades no muestra enlaces de modulo', () => {
    const marca = crearMarca({ nombre: 'Otra', capacidades: {} })
    expect(navegacionPublica('/', marca).map((e) => e.href)).toEqual(['/', '/ingresar'])
  })
  it('el docente no ve la administracion; el admin ve todo', () => {
    const docente = itemsPorRol('DOCENTE').map((i) => i.href)
    expect(docente).toContain('/docente/oferta')
    expect(docente).not.toContain('/admin/tablero')
    expect(itemsPorRol('ADMIN').map((i) => i.href)).toContain('/admin/pagos')
    expect(itemsPorRol('ANALISTA').map((i) => i.href)).toEqual(['/admin/tablero', '/interop'])
  })
  it('el analista ve el tablero y no la administracion operativa (simulador, araucano, pagos)', () => {
    const analista = itemsPorRol('ANALISTA').map((i) => i.href)
    expect(analista).toContain('/admin/tablero')
    expect(analista).not.toContain('/admin/simulador')
    expect(analista).not.toContain('/admin/araucano')
    expect(analista).not.toContain('/admin/pagos')
    expect(itemsPorRol('DOCENTE').map((i) => i.href)).not.toContain('/admin/tablero')
  })
  it('sin capacidad de tablero el analista no ve el tablero', () => {
    const marca = crearMarca({ nombre: 'X', capacidades: { tablero: false } })
    expect(itemsPorRol('ANALISTA', marca).map((i) => i.href)).not.toContain('/admin/tablero')
  })
  it('sin capacidad de pagos no hay enlace a pagos', () => {
    const marca = crearMarca({ nombre: 'X', capacidades: { pagos: false, tablero: true } })
    expect(itemsPorRol('ADMIN', marca).map((i) => i.href)).not.toContain('/admin/pagos')
  })
})

describe('configuracion de acceso', () => {
  it('el demo no declara SSO y la recuperacion apunta a la pantalla propia', () => {
    const config = configuracionAcceso()
    expect(config.proveedoresSso).toEqual([])
    expect(config.rutaRecuperacion).toBe('/recuperar-acceso')
  })
  it('capacidades se leen de la marca', () => {
    expect(puedeUsar(MARCA_DEMO, 'notas')).toBe(true)
    expect(puedeUsar(crearMarca({ nombre: 'X' }), 'notas')).toBe(false)
  })
})
