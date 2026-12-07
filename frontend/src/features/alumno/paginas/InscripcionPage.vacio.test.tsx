// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import InscripcionPage from './InscripcionPage'

vi.mock('../api/alumnoApi', async (importar) => {
  const real = await importar<typeof import('../api/alumnoApi')>()
  return {
    ...real,
    apiPreinscripcion: { carreras: vi.fn(() => Promise.resolve([])) },
    apiInscripcion: {
      inscripciones: vi.fn(() => Promise.resolve([])),
      oferta: vi.fn(() => Promise.resolve([])),
      inscribir: vi.fn(),
      cancelar: vi.fn(),
    },
  }
})

afterEach(() => {
  cleanup()
})

describe('InscripcionPage: estados vacío y de carga', () => {
  it('explica qué hacer sin carreras y no deja un selector mudo', async () => {
    render(<InscripcionPage />)
    expect(screen.getByText('Cargando carreras…')).toBeTruthy()

    expect(await screen.findByText(/No hay carreras disponibles para inscribirte/)).toBeTruthy()
    expect(screen.getByText(/Consultá con la institución cómo habilitar tu carrera\./)).toBeTruthy()
    expect(screen.queryByLabelText('Carrera', { exact: true })).toBeNull()
    expect(screen.queryByText('Cargando carreras…')).toBeNull()
  })
})
