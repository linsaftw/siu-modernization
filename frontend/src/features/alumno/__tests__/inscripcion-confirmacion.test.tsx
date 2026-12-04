// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Comision } from '../api/alumnoApi'
import InscripcionPage from '../paginas/InscripcionPage'

// Confirmacion antes de enviar la inscripcion (G02): el POST solo sale al confirmar en el dialogo.
const inscribir = vi.hoisted(() => vi.fn())
const oferta = vi.hoisted(() => vi.fn())

vi.mock('../api/alumnoApi', async (importar) => {
  const real = await importar<typeof import('../api/alumnoApi')>()
  return {
    ...real,
    apiPreinscripcion: { carreras: vi.fn(() => Promise.resolve([{ id: 'c1', nombre: 'Carrera sintetica' }])) },
    apiInscripcion: {
      inscripciones: vi.fn(() => Promise.resolve([])),
      oferta,
      inscribir,
      cancelar: vi.fn(),
    },
  }
})

const comisionConCupo: Comision = {
  id: 'OFE-2027-1',
  materia: 'Materia sintetica uno',
  codigoMateria: 'MAT-1',
  turno: '',
  cupoDisponible: 3,
  requisitos: [],
  cumpleRequisitos: true,
}

const comisionSinCupo: Comision = { ...comisionConCupo, id: 'OFE-2027-2', materia: 'Materia sintetica dos', codigoMateria: 'MAT-2', cupoDisponible: 0 }

async function elegirCarrera(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(screen.getByLabelText('Carrera', { exact: true }).querySelectorAll('option').length).toBe(2))
  await user.selectOptions(screen.getByLabelText('Carrera', { exact: true }), 'c1')
}

beforeEach(() => {
  inscribir.mockReset()
  oferta.mockReset()
  oferta.mockResolvedValue([comisionConCupo, comisionSinCupo])
  inscribir.mockResolvedValue({
    id: 'sol-1',
    materia: '',
    comision: '',
    estado: 'CONFIRMADA',
    fechaEstado: '2027-03-01T10:00:00Z',
    puedeCancelar: true,
    reciboNumero: '77',
  })
  window.sessionStorage.clear()
})

afterEach(() => {
  cleanup()
})

describe('InscripcionPage: dialogo de confirmacion', () => {
  it('no envia la inscripcion al hacer clic en el disparador: abre el dialogo primero', async () => {
    const user = userEvent.setup()
    render(<InscripcionPage />)
    await elegirCarrera(user)
    const disparador = await screen.findByRole('button', { name: 'Inscribirme en Materia sintetica uno' })
    await user.click(disparador)

    const dialogo = screen.getByRole('dialog')
    expect(dialogo.getAttribute('aria-modal')).toBe('true')
    const titulo = within(dialogo).getByRole('heading', { level: 2, name: 'Confirmar inscripción' })
    expect(dialogo.getAttribute('aria-labelledby')).toBe(titulo.id)
    expect(inscribir).not.toHaveBeenCalled()
  })

  it('Escape cancela sin inscribir y devuelve el foco al disparador', async () => {
    const user = userEvent.setup()
    render(<InscripcionPage />)
    await elegirCarrera(user)
    const disparador = await screen.findByRole('button', { name: 'Inscribirme en Materia sintetica uno' })
    await user.click(disparador)
    expect(screen.getByRole('dialog')).toBeTruthy()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(disparador)
    expect(inscribir).not.toHaveBeenCalled()
  })

  it('el boton Cancelar cierra el dialogo sin inscribir', async () => {
    const user = userEvent.setup()
    render(<InscripcionPage />)
    await elegirCarrera(user)
    await user.click(await screen.findByRole('button', { name: 'Inscribirme en Materia sintetica uno' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(inscribir).not.toHaveBeenCalled()
  })

  it('Tab y Shift+Tab quedan atrapados dentro del dialogo', async () => {
    const user = userEvent.setup()
    render(<InscripcionPage />)
    await elegirCarrera(user)
    await user.click(await screen.findByRole('button', { name: 'Inscribirme en Materia sintetica uno' }))
    const dialogo = screen.getByRole('dialog')
    const dentro = within(dialogo).getAllByRole('button')
    expect(dentro.length).toBe(2)
    await user.tab()
    expect(dialogo.contains(document.activeElement)).toBe(true)
    await user.tab()
    expect(dialogo.contains(document.activeElement)).toBe(true)
    await user.tab({ shift: true })
    expect(dialogo.contains(document.activeElement)).toBe(true)
  })

  it('confirmar envia la inscripcion una sola vez y muestra el numero de recibo que trae la respuesta', async () => {
    const user = userEvent.setup()
    render(<InscripcionPage />)
    await elegirCarrera(user)
    await user.click(await screen.findByRole('button', { name: 'Inscribirme en Materia sintetica uno' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar inscripción' }))

    await waitFor(() => expect(inscribir).toHaveBeenCalledTimes(1))
    expect(inscribir.mock.calls[0][0]).toBe('OFE-2027-1')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await screen.findByText(/Recibo 77/)).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Comprobante de inscripción' })).toBeTruthy()
  })

  it('en comision sin cupo el dialogo avisa que es lista de espera', async () => {
    const user = userEvent.setup()
    render(<InscripcionPage />)
    await elegirCarrera(user)
    await user.click(await screen.findByRole('button', { name: 'Anotarme en lista de espera de Materia sintetica dos' }))
    const dialogo = screen.getByRole('dialog')
    expect(within(dialogo).getByRole('heading', { name: 'Confirmar lista de espera' })).toBeTruthy()
    expect(within(dialogo).getByText(/quedás en lista de espera/)).toBeTruthy()
    expect(inscribir).not.toHaveBeenCalled()
  })
})
