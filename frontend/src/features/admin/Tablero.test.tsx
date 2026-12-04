// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountProvider, type Cuenta } from '../../ui'
import Tablero from './Tablero'

// El tablero (W02) solo lo ven ANALISTA y ADMIN. Con otro rol no se dibuja el formulario ni se consulta la API.
afterEach(() => {
  cleanup()
})

function renderizarCon(cuenta: Cuenta | null) {
  return render(
    <AccountProvider cuenta={cuenta}>
      <Tablero />
    </AccountProvider>,
  )
}

describe('Tablero: control de rol en la pantalla', () => {
  let fetchEspia: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchEspia = vi.fn(() => Promise.resolve(new Response('{"filas":[]}', { status: 200 })))
    vi.stubGlobal('fetch', fetchEspia)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each(['ALUMNO', 'DOCENTE'])('no muestra el formulario ni los datos a %s', (rol) => {
    renderizarCon({ nombre: 'Usuario sintetico', rol })
    expect(screen.getByRole('heading', { level: 1, name: 'Acceso no permitido' })).toBeTruthy()
    expect(screen.getByText(new RegExp(`Tu rol \\(${rol}\\) no puede ver el tablero`))).toBeTruthy()
    expect(screen.queryByRole('form', { name: 'Filtros del tablero' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Consultar' })).toBeNull()
    expect(screen.queryByText('Tablero de gestión')).toBeNull()
    expect(fetchEspia).not.toHaveBeenCalled()
  })

  it('no muestra nada del tablero sin cuenta activa', () => {
    renderizarCon(null)
    expect(screen.getByRole('heading', { level: 1, name: 'Acceso no permitido' })).toBeTruthy()
    expect(screen.queryByRole('form', { name: 'Filtros del tablero' })).toBeNull()
    expect(fetchEspia).not.toHaveBeenCalled()
  })

  it.each(['ANALISTA', 'ADMIN'])('muestra el tablero a %s', (rol) => {
    renderizarCon({ nombre: 'Usuario sintetico', rol })
    expect(screen.getByRole('heading', { level: 1, name: 'Tablero de gestión' })).toBeTruthy()
    expect(screen.getByRole('form', { name: 'Filtros del tablero' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Consultar' })).toBeTruthy()
    expect(fetchEspia).not.toHaveBeenCalled()
  })
})
