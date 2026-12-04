/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { leerTokensColor, razonContraste } from './contraste'

// Se leen los CSS del disco (ver tokens.test.ts). Prueba estatica de la cascada: axe solo mide el estado por defecto,
// asi que el hover/visited de <a class="ui-button ui-button--primario"> se fija aqui de forma explicita.
const leer = (ruta: string): string => readFileSync(new URL(ruta, import.meta.url), 'utf8')
const indexCss = leer('../index.css')
const componentesCss = leer('../styles/components.css')
const claroCss = leer('../styles/tokens.css')
const oscuroCss = leer('../styles/themes.css')

// Color que declara una regla exacta (selector completo) dentro de un CSS.
// Color que declara la ultima regla cuyo selector (o lista de selectores) contiene exactamente `selector`.
function colorDeRegla(css: string, selector: string): string | undefined {
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '')
  let color: string | undefined
  for (const m of sinComentarios.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (!m[1].split(',').map((x) => x.trim()).includes(selector)) continue
    const c = /(?:^|;|\s)color\s*:\s*([^;]+);/.exec(m[2] + ';')
    if (c) color = c[1].trim()
  }
  return color
}

const tokens = (tema: 'claro' | 'oscuro'): Record<string, string> =>
  tema === 'claro' ? leerTokensColor(claroCss) : { ...leerTokensColor(claroCss), ...leerTokensColor(oscuroCss) }

describe('enlace con clase ui-button--primario (Araucano, "Descargar archivo 1")', () => {
  it('index.css fija color en a:hover con un azul que no contrasta sobre el acento claro', () => {
    // Causa verificada: a:hover (0,1,1) pisa al modificador de clase (0,1,0) cuando el enlace recibe hover.
    expect(colorDeRegla(indexCss, 'a:hover')).toBe('#1e3a8a')
    expect(razonContraste('#1e3a8a', '#184d84')).toBeLessThan(4.5)
  })

  it('components.css redefine el color del primario en hover, visited y focus-visible con selector mas especifico', () => {
    for (const selector of ['.ui-button--primario', '.ui-button--primario:hover', '.ui-button--primario:visited', '.ui-button--primario:focus-visible']) {
      expect(colorDeRegla(componentesCss, selector), selector).toBe('var(--ui-color-acento-texto)')
    }
  })

  it('componentes: el secundario conserva el color de acento en hover y visited', () => {
    for (const selector of ['.ui-button--secundario:hover', '.ui-button--secundario:visited']) {
      expect(colorDeRegla(componentesCss, selector), selector).toBe('var(--ui-color-acento)')
    }
  })

  for (const tema of ['claro', 'oscuro'] as const) {
    it(`${tema}: texto del boton primario sobre acento >= 4.5:1 (estados normal, hover y visited)`, () => {
      const t = tokens(tema)
      expect(razonContraste(t['--ui-color-acento-texto'], t['--ui-color-acento'])).toBeGreaterThanOrEqual(4.5)
    })
  }
})
