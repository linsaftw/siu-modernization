import type { FormEvent, ReactNode } from 'react'
import { Button } from './Button'
import { Panel } from './Panel'

export interface AuthPanelProps {
  titulo: string
  descripcion?: string
  accion: string
  onEnviar: (evento: FormEvent<HTMLFormElement>) => void
  // Mensaje de error de la operacion (no de un campo). Se anuncia con role="alert".
  error?: string | null
  pendiente?: boolean
  children: ReactNode
}

// Panel de ingreso o registro. Los campos van dentro de children (FormField).
export function AuthPanel({ titulo, descripcion, accion, onEnviar, error, pendiente = false, children }: AuthPanelProps) {
  return (
    <Panel titulo={titulo}>
      {descripcion ? <p className="ui-page-header__description">{descripcion}</p> : null}
      <form className="ui-stack" onSubmit={onEnviar} noValidate>
        {error ? (
          <div className="ui-alert ui-alert--error" role="alert">
            <span aria-hidden="true">!</span>
            <span>{error}</span>
          </div>
        ) : null}
        {children}
        <div className="ui-row">
          <Button type="submit" variante="primario" disabled={pendiente} aria-disabled={pendiente}>
            {pendiente ? 'Procesando...' : accion}
          </Button>
        </div>
      </form>
    </Panel>
  )
}
