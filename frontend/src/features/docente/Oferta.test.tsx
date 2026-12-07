// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Oferta from './Oferta'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

const comision = { id: 'c-1', materia: 'Álgebra', turno: 'Mañana', cupo: 10, inscriptos: 4, correlativas: [] }

describe('Oferta docente: estado de error con reintento', () => {
  it('el error se anuncia con role=alert y el botón Reintentar recupera las comisiones', async () => {
    const user = userEvent.setup()
    const fetchEspia = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(json({ comisiones: [comision] }))
    vi.stubGlobal('fetch', fetchEspia)
    render(<Oferta />)

    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('No pudimos cargar tus comisiones')
    const reintentar = screen.getByRole('button', { name: 'Reintentar' })
    expect(reintentar).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()

    await user.click(reintentar)
    expect(await screen.findByRole('table', { name: 'Comisiones asignadas al docente' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(fetchEspia).toHaveBeenCalledTimes(2)
  })
})
