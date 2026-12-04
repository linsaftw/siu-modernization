// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog'

// Pruebas de teclado y foco del Dialog en DOM real (jsdom + user-event).
afterEach(() => {
  cleanup()
})

function Caso({ onCerrarExterno }: { onCerrarExterno?: () => void }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)}>
        Abrir
      </button>
      <Dialog
        abierto={abierto}
        titulo="Confirmar"
        onCerrar={() => {
          onCerrarExterno?.()
          setAbierto(false)
        }}
      >
        <button type="button">Cancelar</button>
        <button type="button">Aceptar</button>
      </Dialog>
    </>
  )
}

async function abrirDialogo() {
  const user = userEvent.setup()
  render(<Caso />)
  await user.click(screen.getByRole('button', { name: 'Abrir' }))
  return user
}

describe('Dialog en DOM: foco y teclado', () => {
  it('al abrir mueve el foco al primer control', async () => {
    await abrirDialogo()
    expect(screen.getByRole('dialog', { name: 'Confirmar' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
  })

  it('Tab avanza dentro del dialogo y da la vuelta al ultimo control', async () => {
    const user = await abrirDialogo()
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Aceptar' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
  })

  it('Shift+Tab retrocede y da la vuelta al primer control', async () => {
    const user = await abrirDialogo()
    await user.tab({ shift: true })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Aceptar' }))
    await user.tab({ shift: true })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
  })

  it('el foco no sale del dialogo con muchas pulsaciones de Tab', async () => {
    const user = await abrirDialogo()
    const dialogo = screen.getByRole('dialog')
    for (let i = 0; i < 7; i++) {
      await user.tab()
      expect(dialogo.contains(document.activeElement)).toBe(true)
    }
  })

  it('Escape cierra, avisa una vez y restaura el foco al disparador', async () => {
    const onCerrar = vi.fn()
    const user = userEvent.setup()
    render(<Caso onCerrarExterno={onCerrar} />)
    const disparador = screen.getByRole('button', { name: 'Abrir' })
    await user.click(disparador)
    await user.keyboard('{Escape}')
    expect(onCerrar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(disparador)
  })

  it('un clic dentro del dialogo no lo cierra; Escape despues si, con foco restaurado', async () => {
    const user = await abrirDialogo()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Abrir' }))
  })
})
