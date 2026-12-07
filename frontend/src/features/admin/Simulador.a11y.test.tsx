// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import Simulador from './Simulador'

afterEach(cleanup)

describe('Simulador: error con role=alert y estatus informativo separado', () => {
  it('mantiene el status informativo fuera de cualquier error y conserva el calculo', () => {
    render(<Simulador />)

    const status = screen.getByRole('status')
    expect(status.textContent).toContain('Escenario válido: el resultado se actualizó.')
    expect(status.querySelector('[role="alert"]')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('83,3 %')).toBeTruthy()
  })

  it('muestra el error como alerta accionable sin anidarlo en el status', async () => {
    const user = userEvent.setup()
    render(<Simulador />)

    await user.clear(screen.getByLabelText('Horas contratadas'))
    await user.type(screen.getByLabelText('Horas contratadas'), '-1')

    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('Todos los valores del escenario deben ser números no negativos.')
    expect(alerta.textContent).toContain('Revisá los valores ingresados y volvé a probar.')
    expect(alerta.parentElement?.getAttribute('role')).not.toBe('status')
    expect(document.querySelector('[role="status"] [role="alert"]')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('')
  })
})
