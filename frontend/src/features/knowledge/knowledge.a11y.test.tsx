import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PortalShell } from '../../ui/PortalShell'
import KnowledgePage from './KnowledgePage'

const SECCION = '<section id="kn-contenido" class="kn" aria-labelledby="kn-titulo">'

function contar(html: string, patron: RegExp): number {
  return html.match(patron)?.length ?? 0
}

describe('KnowledgePage: landmarks dentro de PortalShell', () => {
  const html = renderToStaticMarkup(
    <PortalShell>
      <KnowledgePage />
    </PortalShell>,
  )

  it('renderiza un solo main y un solo id contenido', () => {
    expect(contar(html, /<main\b/g)).toBe(1)
    expect(contar(html, /id="contenido"/g)).toBe(1)
    expect(contar(html, /href="#contenido"/g)).toBe(1)
  })

  it('conserva el encabezado y la seccion con nombre propio', () => {
    expect(html).toContain('<h1 id="kn-titulo">Conocimiento académico</h1>')
    expect(contar(html, /<section id="kn-contenido"/g)).toBe(1)
    expect(html).toContain(SECCION)
  })

  it('fuera del shell mantiene un landmark con nombre y no replica el id del shell', () => {
    const suelto = renderToStaticMarkup(<KnowledgePage />)
    expect(contar(suelto, /<main\b/g)).toBe(0)
    expect(contar(suelto, /id="contenido"/g)).toBe(0)
    expect(suelto).toContain(SECCION)
    expect(contar(suelto, /id="kn-titulo"/g)).toBe(1)
  })
})
