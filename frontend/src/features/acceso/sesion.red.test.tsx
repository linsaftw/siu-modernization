// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RequiereSesion } from './sesion'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function renderSesion() {
  return render(
    <RequiereSesion roles={['DOCENTE']} ruta="/docente/oferta">
      <h1>Contenido privado</h1>
    </RequiereSesion>,
  )
}

describe('RequiereSesion: error de red/servidor frente a sesión expirada', () => {
  it('un fallo de red anuncia alerta con reintento y recupera la sesión al reintentar', async () => {
    const user = userEvent.setup()
    const fetchEspia = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(json({ usuario: 'docente', rol: 'DOCENTE' }))
    vi.stubGlobal('fetch', fetchEspia)
    renderSesion()

    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('conexión')
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(screen.queryByRole('textbox', { name: 'Usuario' })).toBeNull()
    expect(fetchEspia).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Contenido privado' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(fetchEspia).toHaveBeenCalledTimes(2)
  })

  it('un HTTP 500 se trata como fallo del servidor y no como ingreso', async () => {
    const fetchEspia = vi.fn(() => Promise.resolve(json({}, 500)))
    vi.stubGlobal('fetch', fetchEspia)
    renderSesion()

    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('servidor')
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 1, name: 'Ingresar' })).toBeNull()
    expect(screen.queryByText(/HTTP 500/)).toBeNull()
  })

  it('un 401 conserva el ingreso sin revelar si la cuenta existe', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json({}, 401))))
    renderSesion()

    expect(await screen.findByRole('heading', { level: 1, name: 'Ingresar' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Usuario' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ingresar' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(/no existe|no encontrada|no registrada/i)).toBeNull()
  })
})
