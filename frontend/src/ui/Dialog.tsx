import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { SELECTOR_FOCUSABLE, siguienteIndiceFoco } from './foco'

export interface DialogProps {
  abierto: boolean
  onCerrar: () => void
  titulo: string
  children: ReactNode
}

// Modal accesible: el foco entra al abrir, Tab y Shift+Tab quedan atrapados dentro,
// Escape cierra y el foco vuelve al elemento que tenia el foco antes de abrir.
export function Dialog({ abierto, onCerrar, titulo, children }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!abierto) return
    const disparador = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const contenedor = ref.current
    const primero = contenedor?.querySelector<HTMLElement>(SELECTOR_FOCUSABLE) ?? contenedor
    primero?.focus()
    return () => {
      disparador?.focus()
    }
  }, [abierto])

  if (!abierto) return null

  function onKeyDown(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key === 'Escape') {
      evento.preventDefault()
      evento.stopPropagation()
      onCerrar()
      return
    }
    if (evento.key !== 'Tab') return
    const contenedor = ref.current
    const items = contenedor ? Array.from(contenedor.querySelectorAll<HTMLElement>(SELECTOR_FOCUSABLE)) : []
    evento.preventDefault()
    if (items.length === 0) {
      contenedor?.focus()
      return
    }
    const actual = items.indexOf(document.activeElement as HTMLElement)
    items[siguienteIndiceFoco(actual, items.length, evento.shiftKey)].focus()
  }

  return (
    <div className="ui-dialog-backdrop">
      <div
        ref={ref}
        className="ui-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <h2 id={id} className="ui-dialog__title">
          {titulo}
        </h2>
        {children}
      </div>
    </div>
  )
}
