import type { EnlacePublico } from './marca'

export interface PublicNavProps {
  enlaces: EnlacePublico[]
  // Ruta actual (pathname). El enlace que coincide lleva aria-current="page".
  rutaActual: string
  etiqueta?: string
}

export function PublicNav({ enlaces, rutaActual, etiqueta = 'Principal' }: PublicNavProps) {
  return (
    <nav aria-label={etiqueta}>
      <ul className="ui-nav">
        {enlaces.map((enlace) => {
          const actual = enlace.href === rutaActual
          return (
            <li key={enlace.href}>
              <a className="ui-nav__item" href={enlace.href} aria-current={actual ? 'page' : undefined}>
                {enlace.etiqueta}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
