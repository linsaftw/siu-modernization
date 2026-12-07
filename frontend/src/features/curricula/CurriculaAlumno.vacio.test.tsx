// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listarCarreras, type CarreraDto } from './curricula'
import CurriculaAlumno from './CurriculaAlumno'

vi.mock('./curricula', async (importar) => {
  const real = await importar<typeof import('./curricula')>()
  return { ...real, listarCarreras: vi.fn() }
})

const cargarCarreras = vi.mocked(listarCarreras)
const carrera: CarreraDto = {
  id: 1,
  institucion: 'Institucion sintetica',
  codigo: 'C1',
  nombre: 'Carrera sintetica',
  tituloOtorgado: 'Titulo sintetico',
  duracionAnios: 4,
  estado: 'ACTIVA',
}

beforeEach(() => {
  cargarCarreras.mockReset()
})

afterEach(() => {
  cleanup()
})

describe('CurriculaAlumno: estados vacíos con siguiente paso', () => {
  it('sin carreras ofrece consultar a la institución y no muestra el selector', async () => {
    cargarCarreras.mockResolvedValue([])
    render(<CurriculaAlumno />)
    expect(screen.getByText('Cargando carreras…')).toBeTruthy()

    expect(await screen.findByText(/No hay carreras disponibles para consultar el plan de estudios/)).toBeTruthy()
    expect(screen.getByText(/Consultá con la institución\./)).toBeTruthy()
    expect(screen.queryByLabelText('Carrera', { exact: true })).toBeNull()
  })

  it('sin plan elegido pide elegir una carrera con planes en lugar de dejar un área muda', async () => {
    cargarCarreras.mockResolvedValue([carrera])
    render(<CurriculaAlumno />)

    expect(await screen.findByLabelText('Carrera', { exact: true })).toBeTruthy()
    expect(screen.getByText(/Elegí una carrera con planes disponibles para ver sus materias y sus correlativas\./)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })
})
