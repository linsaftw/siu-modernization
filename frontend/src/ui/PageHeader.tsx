import type { ReactNode } from 'react'

export interface PageHeaderProps {
  titulo: string
  descripcion?: string
  // Acciones de la pagina (botones). Van a la derecha en pantallas anchas y debajo en angostas.
  acciones?: ReactNode
}

// Encabezado de pagina: un unico h1 por pantalla.
export function PageHeader({ titulo, descripcion, acciones }: PageHeaderProps) {
  return (
    <header className="ui-page-header">
      <div style={{ minWidth: 0 }}>
        <h1 className="ui-page-header__title">{titulo}</h1>
        {descripcion ? <p className="ui-page-header__description">{descripcion}</p> : null}
      </div>
      {acciones ? <div className="ui-row">{acciones}</div> : null}
    </header>
  )
}
