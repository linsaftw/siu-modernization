// @vitest-environment jsdom
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Vitest no devuelve el contenido de los CSS con import ?raw: se leen del disco.
// Se usa la ruta del archivo de test: Vite reescribe new URL(..., import.meta.url).
const directorioUi = dirname(fileURLToPath(import.meta.url))
const leerCss = (nombre: string): string => readFileSync(resolve(directorioUi, '../styles', nombre), 'utf8')
const baseCss = leerCss('base.css')
const componentesCss = leerCss('components.css')
const tokensCss = leerCss('tokens.css')

function regla(css: string, selector: string): string {
  const inicio = css.indexOf(`${selector} {`)
  if (inicio < 0) return ''
  const fin = css.indexOf('}', inicio)
  return css.slice(inicio, fin < 0 ? css.length : fin + 1)
}

function pixelesToken(css: string, nombre: string): number {
  const hallazgo = new RegExp(`${nombre}\\s*:\\s*(\\d+(?:\\.\\d+)?)px`).exec(css)
  return hallazgo ? Number(hallazgo[1]) : Number.NaN
}

interface Medida {
  clientWidth: number
  scrollWidth: number
}

// jsdom no calcula layout: los anchos se fijan con datos sinteticos para ejercitar la medicion.
function fijarMedida(elemento: Element, clientWidth: number, scrollWidth: number): void {
  Object.defineProperty(elemento, 'clientWidth', { configurable: true, value: clientWidth })
  Object.defineProperty(elemento, 'scrollWidth', { configurable: true, value: scrollWidth })
}

function montarTabla(ancho: number): { raiz: HTMLElement; contenedor: HTMLElement; control: HTMLInputElement } {
  const raiz = document.createElement('div')
  raiz.className = 'ui-root'
  const contenedor = document.createElement('div')
  contenedor.className = 'ui-table-wrap'
  const tabla = document.createElement('table')
  tabla.className = 'ui-table'
  const thead = document.createElement('thead')
  const th = document.createElement('th')
  th.scope = 'col'
  th.textContent = 'Calificacion'
  thead.append(th)
  const tbody = document.createElement('tbody')
  const tr = document.createElement('tr')
  const td = document.createElement('td')
  td.dataset.label = th.textContent
  const control = document.createElement('input')
  control.type = 'text'
  control.setAttribute('aria-label', 'Calificacion de Estudiante Sintetico')
  td.append(control)
  tr.append(td)
  tbody.append(tr)
  tabla.append(thead, tbody)
  contenedor.append(tabla)
  raiz.append(contenedor)
  document.body.replaceChildren(raiz)

  const anchoUtil = ancho - 32
  fijarMedida(document.documentElement, ancho, ancho)
  fijarMedida(contenedor, anchoUtil, anchoUtil + 480)
  return { raiz, contenedor, control }
}

// La misma medicion que debe usar la suite de navegador: documento y contenedores con tabla.
function medir(raiz: HTMLElement): { documento: Medida; contenedores: Medida[] } {
  const documento = raiz.ownerDocument?.documentElement as HTMLElement
  const contenedores = Array.from(raiz.querySelectorAll<HTMLElement>('.ui-table-wrap'))
  const medida = (elemento: Element): Medida => ({
    clientWidth: elemento.clientWidth,
    scrollWidth: elemento.scrollWidth,
  })
  return { documento: medida(documento), contenedores: contenedores.map(medida) }
}

describe('B3-U10: el desborde no se oculta en la raiz', () => {
  it('.ui-root no recorta el desborde horizontal del documento', () => {
    expect(regla(baseCss, '.ui-root')).not.toMatch(/overflow(?:-x)?\s*:\s*(?:hidden|clip)/)
    expect(baseCss).not.toMatch(/overflow-x\s*:\s*(?:hidden|clip)/)
  })

  it('el contenedor de tabla desplaza en horizontal y deja sitio al anillo de foco', () => {
    const wrap = regla(componentesCss, '.ui-table-wrap')
    expect(wrap).toMatch(/overflow-x\s*:\s*auto/)
    expect(wrap).not.toMatch(/overflow(?:-x)?\s*:\s*(?:hidden|clip)/)
    expect(wrap).toMatch(/max-width\s*:\s*100%/)
    expect(wrap).toMatch(/min-width\s*:\s*0/)
    expect(wrap).toMatch(/padding\s*:\s*var\(--ui-space-1\)/)
    const anillo = pixelesToken(tokensCss, '--ui-foco-grosor') + pixelesToken(tokensCss, '--ui-foco-desfase')
    expect(pixelesToken(tokensCss, '--ui-space-1')).toBeGreaterThanOrEqual(anillo)
  })

  it('en movil los encabezados siguen en el arbol de accesibilidad via data-label', () => {
    const movil = componentesCss.slice(componentesCss.indexOf('@media (max-width: 640px)'))
    expect(movil).toMatch(/content\s*:\s*attr\(data-label\)/)
    expect(movil).not.toMatch(/\.ui-table thead\s*\{[^}]*display\s*:\s*none/)
  })
})

describe('B3-U10: medicion del desborde interno con datos sinteticos', () => {
  for (const ancho of [320, 360, 768, 1440]) {
    it(`a ${ancho} px detecta el desborde del contenedor aunque el documento no desborde`, () => {
      const { raiz, contenedor, control } = montarTabla(ancho)
      const medida = medir(raiz)

      expect(medida.documento.scrollWidth).toBeLessThanOrEqual(medida.documento.clientWidth)
      expect(medida.contenedores).toHaveLength(1)
      expect(medida.contenedores[0].scrollWidth).toBeGreaterThan(medida.contenedores[0].clientWidth)

      control.focus()
      expect(document.activeElement).toBe(control)
      expect(contenedor.contains(document.activeElement)).toBe(true)
    })
  }

  it('detecta el desborde del documento cuando no hay contenedor con tabla', () => {
    const raiz = document.createElement('div')
    raiz.className = 'ui-root'
    document.body.replaceChildren(raiz)
    fijarMedida(document.documentElement, 360, 480)

    const medida = medir(raiz)
    expect(medida.contenedores).toHaveLength(0)
    expect(medida.documento.scrollWidth).toBeGreaterThan(medida.documento.clientWidth)
  })
})
