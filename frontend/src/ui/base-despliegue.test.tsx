// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../features/acceso/rutas', async (importOriginal) => {
  const real = await importOriginal<typeof import('../features/acceso/rutas')>()
  return { ...real, BASE_APP: '/demo/' }
})

vi.mock('../features/knowledge/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../features/knowledge/api')>()
  return {
    ...real,
    responder: vi.fn().mockRejectedValue(Object.assign(new Error('Sesión vencida'), { status: 401 })),
  }
})

vi.mock('../features/alumno/api/alumnoApi', async (importOriginal) => {
  const real = await importOriginal<typeof import('../features/alumno/api/alumnoApi')>()
  return {
    ...real,
    apiAcceso: {
      ...real.apiAcceso,
      confirmarRecuperacion: vi.fn().mockResolvedValue(undefined),
    },
  }
})

import { apiAcceso, ErrorApi } from '../features/alumno/api/alumnoApi'
import RecuperacionAccesoPage from '../features/alumno/paginas/RecuperacionAccesoPage'
import KnowledgePage from '../features/knowledge/KnowledgePage'
import { crearMarca } from './marca'
import { PortalShell } from './PortalShell'

afterEach(cleanup)

function enviarClaveValida(): void {
  render(<RecuperacionAccesoPage token="token-demo" />)
  const campos = document.querySelectorAll<HTMLInputElement>('input[type="password"]')
  fireEvent.change(campos[0], { target: { value: 'ClaveSegura123' } })
  fireEvent.change(campos[1], { target: { value: 'ClaveSegura123' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar clave nueva' }))
}

describe('enlaces internos bajo la base /demo/', () => {
  it('la marca y el pie usan la base; externos y anclas quedan intactos', () => {
    const marca = crearMarca({
      nombre: 'Campus Demo',
      enlaces: [
        { etiqueta: 'Inicio', href: '/' },
        { etiqueta: 'Ingresar', href: '/ingresar' },
        { etiqueta: 'Ayuda', href: 'https://ejemplo.org/ayuda' },
        { etiqueta: 'Ancla', href: '#contenido' },
      ],
    })
    const html = renderToStaticMarkup(<PortalShell marca={marca}>contenido</PortalShell>)
    expect(html).toContain('class="ui-shell__brand" href="/demo/"')
    expect(html).toContain('class="ui-nav__item" href="/demo/ingresar"')
    expect(html).toContain('class="ui-nav__item" href="https://ejemplo.org/ayuda"')
    expect(html).toContain('class="ui-nav__item" href="#contenido"')
    expect(html).not.toContain('href="/ingresar"')
  })

  it('KnowledgePage prefija el enlace del aviso de sesión vencida', async () => {
    render(<KnowledgePage />)
    fireEvent.change(screen.getByLabelText('Pregunta'), { target: { value: '¿Hay evidencia?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Preguntar con citas' }))
    const enlace = await screen.findByRole('link', { name: 'Volver a ingresar' })
    expect(enlace.getAttribute('href')).toBe('/demo/ingresar')
  })

  it('RecuperacionAccesoPage prefija el enlace de ingreso tras guardar la clave', async () => {
    enviarClaveValida()
    const enlace = await screen.findByRole('link', { name: 'Ir a ingresar' })
    expect(enlace.getAttribute('href')).toBe('/demo/ingresar')
  })

  it('RecuperacionAccesoPage prefija el enlace para pedir otro enlace', async () => {
    vi.mocked(apiAcceso.confirmarRecuperacion).mockRejectedValueOnce(
      new ErrorApi(410, 'expirado', 'El enlace venció.'),
    )
    enviarClaveValida()
    const enlace = await screen.findByRole('link', { name: 'Pedir enlace nuevo' })
    expect(enlace.getAttribute('href')).toBe('/demo/recuperar-acceso')
  })
})
