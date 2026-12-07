// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountProvider } from '../../ui'
import Tablero from './Tablero'

const cuenta = { nombre: 'Analista sintetico', rol: 'ANALISTA' }

function responder(filas: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ filas }), { status: 200 }))))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Tablero: estado vacío accionable', () => {
  it('informa el filtro a probar y no dibuja celdas sin filas', async () => {
    const user = userEvent.setup()
    responder([])
    render(
      <AccountProvider cuenta={cuenta}>
        <Tablero />
      </AccountProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Consultar' }))
    expect(await screen.findByText(/No hay agregados para el período 2027-1/)).toBeTruthy()
    expect(screen.getByText(/Probá con otro período\./)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(document.querySelectorAll('td, th')).toHaveLength(0)
  })

  it('menciona el filtro de carrera cuando se aplicó y sigue sin tabla', async () => {
    const user = userEvent.setup()
    responder([])
    render(
      <AccountProvider cuenta={cuenta}>
        <Tablero />
      </AccountProvider>,
    )

    await user.type(screen.getByLabelText('Carrera (opcional)'), 'Carrera sintetica')
    await user.click(screen.getByRole('button', { name: 'Consultar' }))
    expect(await screen.findByText(/No hay agregados para el período 2027-1 y la carrera Carrera sintetica/)).toBeTruthy()
    expect(screen.getByText(/quitá el filtro de carrera/)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('conserva la tabla, la supresión de grupos menores a 5 y la exportación con filas', async () => {
    const user = userEvent.setup()
    responder([
      { grupo: 'Grupo chico', poblacion: 4, retenidos: 2 },
      { grupo: 'Grupo grande', poblacion: 10, retenidos: 6 },
    ])
    render(
      <AccountProvider cuenta={cuenta}>
        <Tablero />
      </AccountProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Consultar' }))
    expect(await screen.findByRole('table')).toBeTruthy()
    expect(screen.getByText('Suprimido (menos de 5)')).toBeTruthy()
    expect(screen.getByText('60,0 %')).toBeTruthy()
    expect(screen.queryByText('50,0 %')).toBeNull()
    expect(screen.getByRole('button', { name: 'Exportar CSV agregado' })).toBeTruthy()
  })
})
