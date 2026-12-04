import type { ReactNode } from 'react'

export type TipoEstado = 'exito' | 'alerta' | 'error' | 'info'

export interface StatusProps {
  tipo: TipoEstado
  children: ReactNode
  // "alerta" = caja de mensaje; "badge" = etiqueta corta. Siempre con icono y texto, nunca solo color.
  forma?: 'alerta' | 'badge'
}

const ICONO: Record<TipoEstado, string> = {
  exito: '✓',
  alerta: '!',
  error: '✕',
  info: 'i',
}

// Errores usan role="alert" (anuncio inmediato); los demas, role="status" (cortes).
export function Status({ tipo, children, forma = 'alerta' }: StatusProps) {
  const rol = tipo === 'error' ? 'alert' : 'status'
  if (forma === 'badge') {
    return (
      <span className={`ui-badge ui-badge--${tipo}`} role={rol}>
        <span aria-hidden="true">{ICONO[tipo]}</span>
        <span>{children}</span>
      </span>
    )
  }
  return (
    <div className={`ui-alert ui-alert--${tipo}`} role={rol}>
      <span aria-hidden="true">{ICONO[tipo]}</span>
      <span>{children}</span>
    </div>
  )
}
