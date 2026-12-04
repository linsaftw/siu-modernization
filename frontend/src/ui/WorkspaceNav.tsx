import { useId, useState } from 'react'

export interface ItemNavegacion {
  id: string
  etiqueta: string
  href: string
}

export interface WorkspaceNavProps {
  items: ItemNavegacion[]
  // Id del item activo: recibe aria-current="page".
  actualId: string
  etiqueta: string
  // Texto del boton que pliega el menu en pantallas angostas (640 px o menos).
  etiquetaMenu?: string
}

// Navegacion del workspace. En movil el menu se pliega con un boton con aria-expanded.
export function WorkspaceNav({ items, actualId, etiqueta, etiquetaMenu = 'Menu' }: WorkspaceNavProps) {
  const [abierto, setAbierto] = useState(false)
  const idLista = useId()
  return (
    <nav aria-label={etiqueta}>
      <button
        type="button"
        className="ui-button ui-button--secundario ui-nav__toggle"
        aria-expanded={abierto}
        aria-controls={idLista}
        onClick={() => setAbierto((v) => !v)}
      >
        {etiquetaMenu}
      </button>
      <ul id={idLista} className="ui-nav ui-nav--plegable" data-abierto={abierto ? 'true' : 'false'}>
        {items.map((item) => (
          <li key={item.id}>
            <a
              className="ui-nav__item"
              href={item.href}
              aria-current={item.id === actualId ? 'page' : undefined}
            >
              {item.etiqueta}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
