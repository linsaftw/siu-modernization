// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiNotas, ErrorApi } from '../api/alumnoApi'
import type { RegistroNota } from '../dominio/notas'
import NotasPage from './NotasPage'

vi.mock('../api/alumnoApi', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api/alumnoApi')>()
  return { ...real, apiNotas: { listar: vi.fn() } }
})

const listar = vi.mocked(apiNotas.listar)

afterEach(() => {
  cleanup()
  listar.mockReset()
})

describe('NotasPage: error con role=alert y estatus informativo separado', () => {
  it('anuncia el error como alerta con una salida accionable y sin status que lo contenga', async () => {
    listar.mockImplementation(async () => {
      throw new ErrorApi(500, 'FALLO_DEMO', 'No pudimos conectarnos con el demo.')
    })

    render(<NotasPage />)

    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('No pudimos conectarnos con el demo.')
    expect(alerta.textContent).toContain('Volvé a intentar en unos minutos.')
    expect(document.querySelector('[role="status"] [role="alert"]')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('informa la carga en una region role=status sin alerta', () => {
    listar.mockImplementation(() => new Promise<RegistroNota[]>(() => {}))

    render(<NotasPage />)

    expect(screen.getByRole('status').textContent).toContain('Cargando tus notas…')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('informa el estado vacio en role=status y mantiene la tabla fuera del error', async () => {
    listar.mockResolvedValue([])

    render(<NotasPage />)

    expect((await screen.findByRole('status')).textContent).toContain('Todavía no hay notas cargadas.')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('conserva la tabla, la precision decimal y el status informativo con datos', async () => {
    const registro: RegistroNota = {
      espacio: 'Algebra I',
      codigo: 'A1',
      nombre: 'Álgebra I',
      periodo: '2027-1',
      nota: '7.5',
      condicion: 'APROBADA',
      fecha: '2027-03-10',
    }
    listar.mockResolvedValue([registro])

    render(<NotasPage />)

    expect((await screen.findByRole('status')).textContent).toContain('Calificaciones disponibles: 1.')
    expect(screen.getByRole('table')).toBeTruthy()
    expect(screen.getByText('7,50')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
