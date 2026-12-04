import { useId, type ReactNode } from 'react'

export interface PanelProps {
  titulo: string
  children: ReactNode
}

// Seccion con titulo. El titulo se liga con aria-labelledby.
export function Panel({ titulo, children }: PanelProps) {
  const id = useId()
  return (
    <section className="ui-panel" aria-labelledby={id}>
      <h2 id={id} className="ui-panel__title">
        {titulo}
      </h2>
      {children}
    </section>
  )
}
