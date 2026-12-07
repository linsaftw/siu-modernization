// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RequiereSesion } from '../acceso/sesion'
import Pagos from './Pagos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

function sesion(): Response {
  return json({ usuario: 'admin', rol: 'ADMIN' })
}

function esSesion(url: string | URL | Request): boolean {
  return String(url).includes('/acceso/sesion')
}

function datosPagos(url: string | URL | Request): Response {
  const ruta = String(url)
  return ruta.includes('asientos') ? json({ asientos: [] }) : json({ operaciones: [] })
}

function renderDentroDeSesion() {
  return render(
    <RequiereSesion roles={['ADMIN']} ruta="/admin/pagos">
      <Pagos />
    </RequiereSesion>,
  )
}

function expectShellUnico() {
  expect(screen.getAllByRole('main')).toHaveLength(1)
  expect(document.querySelectorAll('#contenido')).toHaveLength(1)
  expect(screen.getAllByRole('link', { name: 'Saltar al contenido' })).toHaveLength(1)
}

describe('Pagos: sin PortalShell anidado dentro de RequiereSesion', () => {
  it('la carga conserva h1 y estado accesible con un solo shell', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string | URL | Request) =>
        esSesion(url) ? Promise.resolve(sesion()) : new Promise(() => {}),
      ),
    )
    renderDentroDeSesion()

    expect(await screen.findByRole('heading', { level: 1, name: 'Pagos y conciliación' })).toBeTruthy()
    expect(screen.getByRole('status')).toBeTruthy()
    expectShellUnico()
  })

  it('el error ofrece reintento accesible sin duplicar el shell y recupera la tabla', async () => {
    const user = userEvent.setup()
    let fallarUnaVez = true
    const fetchEspia = vi.fn((url: string | URL | Request) => {
      if (esSesion(url)) return Promise.resolve(sesion())
      if (fallarUnaVez) {
        fallarUnaVez = false
        return Promise.reject(new TypeError('Failed to fetch'))
      }
      return Promise.resolve(datosPagos(url))
    })
    vi.stubGlobal('fetch', fetchEspia)
    renderDentroDeSesion()

    expect((await screen.findByRole('alert')).textContent).toContain('No pudimos cargar')
    expect(screen.getByRole('heading', { level: 1, name: 'Pagos y conciliación' })).toBeTruthy()
    expectShellUnico()
    expect(screen.queryByRole('table')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('table', { name: 'Operaciones de la pasarela sandbox' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expectShellUnico()
    expect(fetchEspia).toHaveBeenCalledTimes(5)
  })
})
