// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from '../App'

const RUTAS_ALUMNO = ['/preinscripcion', '/inscripcion', '/notas', '/recuperar-acceso']
const RUTAS_PUBLICAS = ['/', '/ingresar', '/curricula', '/ruta-inexistente']

function htmlEn(ruta: string): string {
  window.history.pushState({}, '', ruta)
  return renderToStaticMarkup(<App />)
}

function contarSaltos(html: string): number {
  return (html.match(/href="#contenido"/g) ?? []).length
}

describe('enlace de salto al contenido', () => {
  it.each(RUTAS_ALUMNO)('%s tiene exactamente un skip-link hacia #contenido', (ruta) => {
    const html = htmlEn(ruta)
    expect(contarSaltos(html)).toBe(1)
    expect(html).toContain('class="ui-skip-link" href="#contenido"')
    expect(html).not.toContain('class="saltar-contenido"')
    expect(html).toContain('<main id="contenido"')
  })

  it('las rutas publicas y el fallback siguen teniendo un solo skip-link', () => {
    for (const ruta of RUTAS_PUBLICAS) {
      expect(contarSaltos(htmlEn(ruta))).toBe(1)
    }
    expect(htmlEn('/ruta-inexistente')).toContain('Página no encontrada')
  })
})
