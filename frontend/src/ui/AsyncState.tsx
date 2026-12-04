import type { ReactNode } from 'react'

export type EstadoAsync = 'cargando' | 'vacio' | 'error' | 'listo'

export interface AsyncStateProps {
  estado: EstadoAsync
  children?: ReactNode
  textoCargando?: string
  textoVacio: string
  // Accion siguiente para el estado vacio (por ejemplo, un boton o enlace).
  accionVacio?: ReactNode
  textoError?: string
  // Accion de reintento para el estado de error.
  accionError?: ReactNode
}

// Muestra cargando (role="status"), vacio, error (role="alert") o el contenido ya listo.
export function AsyncState({
  estado,
  children,
  textoCargando = 'Cargando...',
  textoVacio,
  accionVacio,
  textoError = 'No se pudo completar la operacion. Intenta de nuevo.',
  accionError,
}: AsyncStateProps) {
  if (estado === 'cargando') {
    return (
      <p role="status" aria-live="polite" className="ui-field__ayuda">
        {textoCargando}
      </p>
    )
  }
  if (estado === 'error') {
    return (
      <div className="ui-alert ui-alert--error" role="alert">
        <span aria-hidden="true">✕</span>
        <div className="ui-stack" style={{ gap: 'var(--ui-space-2)' }}>
          <span>{textoError}</span>
          {accionError}
        </div>
      </div>
    )
  }
  if (estado === 'vacio') {
    return (
      <div className="ui-empty">
        <p style={{ margin: 0 }}>{textoVacio}</p>
        {accionVacio}
      </div>
    )
  }
  return <>{children}</>
}
