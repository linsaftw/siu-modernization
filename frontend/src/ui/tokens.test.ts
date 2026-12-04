/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { leerTokensColor, razonContraste } from './contraste'
import { CAPACIDADES, MARCA_DEMO, crearMarca } from './marca'
import { siguienteIndiceFoco } from './foco'

// Se leen los CSS del disco: en Vitest el import ?raw de CSS no devuelve el contenido.
const leerCss = (nombre: string): string => readFileSync(new URL(`../styles/${nombre}`, import.meta.url), 'utf8')
const claroCss = leerCss('tokens.css')
const oscuroCss = leerCss('themes.css')
const componentesCss = leerCss('components.css')

// Tokens que docs/UI.md exige como grupos minimos.
const TOKENS_REQUERIDOS = [
  '--ui-color-fondo',
  '--ui-color-superficie',
  '--ui-color-texto',
  '--ui-color-texto-suave',
  '--ui-color-acento',
  '--ui-color-acento-texto',
  '--ui-color-exito',
  '--ui-color-alerta',
  '--ui-color-error',
  '--ui-color-info',
  '--ui-foco-color',
]

function tokensEfectivos(tema: 'claro' | 'oscuro'): Record<string, string> {
  const base = leerTokensColor(claroCss)
  return tema === 'claro' ? base : { ...base, ...leerTokensColor(oscuroCss) }
}

describe('tokens --ui-* de color', () => {
  it('el tema claro define los valores del addendum', () => {
    const t = leerTokensColor(claroCss)
    expect(t['--ui-color-fondo']).toBe('#f4f7fb')
    expect(t['--ui-color-superficie']).toBe('#ffffff')
    expect(t['--ui-color-texto']).toBe('#172536')
    expect(t['--ui-color-texto-suave']).toBe('#49596b')
    expect(t['--ui-color-acento']).toBe('#184d84')
    expect(t['--ui-color-exito']).toBe('#14633b')
    expect(t['--ui-color-alerta']).toBe('#784800')
    expect(t['--ui-color-error']).toBe('#a02332')
    expect(t['--ui-foco-color']).toBe('#2563eb')
    expect(t['--ui-color-borde']).toBe('#c8d2de')
  })

  it('todos los tokens requeridos existen en ambos temas', () => {
    for (const tema of ['claro', 'oscuro'] as const) {
      const t = tokensEfectivos(tema)
      for (const nombre of TOKENS_REQUERIDOS) {
        expect(t[nombre], `${tema}: ${nombre}`).toMatch(/^#[0-9a-f]{6}$/)
      }
    }
  })

  const pares: Array<[string, string, number, string]> = [
    ['--ui-color-texto', '--ui-color-fondo', 4.5, 'texto sobre fondo'],
    ['--ui-color-texto', '--ui-color-superficie', 4.5, 'texto sobre superficie'],
    ['--ui-color-texto-suave', '--ui-color-fondo', 4.5, 'texto suave sobre fondo'],
    ['--ui-color-texto-suave', '--ui-color-superficie', 4.5, 'texto suave sobre superficie'],
    ['--ui-color-acento-texto', '--ui-color-acento', 4.5, 'boton primario'],
    ['--ui-color-acento', '--ui-color-superficie', 4.5, 'enlace y boton secundario'],
    ['--ui-color-exito', '--ui-color-superficie', 4.5, 'estado exito'],
    ['--ui-color-alerta', '--ui-color-superficie', 4.5, 'estado alerta'],
    ['--ui-color-error', '--ui-color-superficie', 4.5, 'estado error'],
    ['--ui-color-info', '--ui-color-superficie', 4.5, 'estado info'],
    ['--ui-color-peligro', '--ui-color-acento-texto', 4.5, 'boton peligro'],
    ['--ui-foco-color', '--ui-color-superficie', 3, 'anillo de foco (no texto)'],
    ['--ui-color-borde-control', '--ui-color-superficie', 3, 'borde de control (no texto)'],
  ]

  for (const tema of ['claro', 'oscuro'] as const) {
    for (const [a, b, minimo, etiqueta] of pares) {
      it(`${tema}: ${etiqueta} >= ${minimo}:1`, () => {
        const t = tokensEfectivos(tema)
        const ratio = razonContraste(t[a], t[b])
        expect(ratio, `${a} ${t[a]} sobre ${b} ${t[b]}`).toBeGreaterThanOrEqual(minimo)
      })
    }
  }

  it('los controles (boton, campo, pasos) usan el borde de control 3:1, no el decorativo', () => {
    // WCAG 1.4.11: el contorno que identifica un control debe llegar a 3:1. --ui-color-borde queda para separadores.
    const bloque = (selector: string): string => {
      const i = componentesCss.indexOf(`${selector} {`)
      expect(i, selector).toBeGreaterThanOrEqual(0)
      return componentesCss.slice(i, componentesCss.indexOf('}', i))
    }
    expect(bloque('.ui-button')).toContain('var(--ui-color-borde-control)')
    expect(bloque('.ui-field__input')).toContain('var(--ui-color-borde-control)')
    expect(bloque('.ui-steps__item')).toContain('var(--ui-color-borde-control)')
    expect(bloque('.ui-field__input')).not.toMatch(/border:\s*1px solid var\(--ui-color-borde\)/)
  })

  it('los componentes no usan hexadecimales ni z-index numericos', () => {
    expect(componentesCss).not.toMatch(/#[0-9a-fA-F]{3,6}\b/)
    expect(componentesCss).not.toMatch(/z-index:\s*\d/)
  })
})

describe('contraste', () => {
  it('negro sobre blanco da 21:1', () => {
    expect(razonContraste('#000000', '#ffffff')).toBeCloseTo(21, 5)
  })

  it('rechaza hexadecimales invalidos', () => {
    expect(() => razonContraste('#zzz', '#ffffff')).toThrow()
  })
})

describe('siguienteIndiceFoco', () => {
  it('avanza y da la vuelta al final', () => {
    expect(siguienteIndiceFoco(0, 3, false)).toBe(1)
    expect(siguienteIndiceFoco(2, 3, false)).toBe(0)
  })

  it('retrocede y da la vuelta al principio con Shift+Tab', () => {
    expect(siguienteIndiceFoco(1, 3, true)).toBe(0)
    expect(siguienteIndiceFoco(0, 3, true)).toBe(2)
  })

  it('entra por el primero o el ultimo si el foco esta fuera', () => {
    expect(siguienteIndiceFoco(-1, 3, false)).toBe(0)
    expect(siguienteIndiceFoco(-1, 3, true)).toBe(2)
  })

  it('sin elementos devuelve -1', () => {
    expect(siguienteIndiceFoco(0, 0, false)).toBe(-1)
  })
})

describe('marca configurable', () => {
  it('por defecto es Campus Abierto Demo', () => {
    expect(MARCA_DEMO.nombre).toBe('Campus Abierto Demo')
  })

  it('una institucion sobrescribe nombre y capacidades, el resto queda en false', () => {
    const marca = crearMarca({ nombre: 'Instituto Ejemplo', capacidades: { notas: true } })
    expect(marca.nombre).toBe('Instituto Ejemplo')
    expect(marca.capacidades.notas).toBe(true)
    for (const cap of CAPACIDADES.filter((c) => c !== 'notas')) {
      expect(marca.capacidades[cap]).toBe(false)
    }
  })
})
