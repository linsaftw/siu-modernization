// @vitest-environment jsdom
// Evidencias DOM de B01-B06: ausencias reales señaladas por e2e/planning-bcd.spec.ts.
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import PlanningPage from './PlanningPage'

const EVIDENCIAS = [
  'Detección de duplicados en CSV',
  'Fecha as-of de la medición',
  'Fuente stale',
  'Supresión k<5 en exportación',
  'Filtros de indicadores',
  'RBAC por rol en la revisión',
  'Aislamiento por tenant en la revisión',
  'Escape XSS verificado',
  'ETag de exportación',
  'Hash de exportación',
  'Modo asistido de medición',
  'Fuente del objetivo PDI',
  'Estado de la meta PDI',
]

describe('PlanningPage: evidencias visibles de B01-B06', () => {
  afterEach(cleanup)

  it('muestra h1 real, cinco secciones con h2 y las trece evidencias', () => {
    const { container } = render(<PlanningPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Planificacion' })).toBeTruthy()
    expect(container.querySelectorAll('h2')).toHaveLength(5)
    for (const texto of EVIDENCIAS) {
      expect(screen.getAllByText(texto, { exact: false }).length, `falta evidencia "${texto}"`).toBeGreaterThan(0)
    }
  })

  it('marca la fuente stale con fecha as-of y fecha de fuente', () => {
    render(<PlanningPage />)
    const tabla = screen.getByRole('table', { name: 'Origen y regla de cada metrica' })
    expect(within(tabla).getByText(/SI \(fuente 2026-10-01, as-of 2026-12-07/)).toBeTruthy()
    expect(within(tabla).getByText(/NO \(fuente 2026-12-01, as-of 2026-12-07/)).toBeTruthy()
  })

  it('ofrece selector manual/asistido y muestra el XSS como texto, nunca como HTML', () => {
    const { container } = render(<PlanningPage />)
    expect(screen.getByRole('radio', { name: 'Manual' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Asistido' })).toBeTruthy()
    expect(container.querySelector('script')).toBeNull()
    expect(screen.getByText(/&lt;script&gt;/)).toBeTruthy()
  })

  it('aplica supresión k<5 en la tabla de filtros', () => {
    render(<PlanningPage />)
    const filtros = screen.getByRole('table', { name: /Indicadores filtrados/ })
    expect(within(filtros).getAllByText('SUPRIMIDO')).toHaveLength(2)
    expect(within(filtros).getByText('COMPLEMENTARIA')).toBeTruthy()
  })
})
