import type { ReactNode } from 'react'
import { BASE_APP, hrefRuta } from '../features/acceso/rutas'
import { AccountSummary } from './AccountContext'
import { MARCA_DEMO, type MarcaInstitucion } from './marca'

// Enlaces externos, anclas y protocol-relative no llevan la base de despliegue.
function hrefConBase(href: string): string {
  return /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(href) ? href : hrefRuta(href, BASE_APP)
}

export interface PortalShellProps {
  marca?: MarcaInstitucion
  // Navegacion ya construida (PublicNav o WorkspaceNav). Va en la cabecera, debajo de la marca.
  nav?: ReactNode
  children: ReactNode
  // Id del elemento de contenido al que salta el enlace "Saltar al contenido".
  idContenido?: string
}

// Contenedor de pagina: skip-link, cabecera con marca y cuenta, main (landmark), pie con marca.
export function PortalShell({ marca = MARCA_DEMO, nav, children, idContenido = 'contenido' }: PortalShellProps) {
  return (
    <div className="ui-root">
      <div className="ui-shell">
        <a className="ui-skip-link" href={`#${idContenido}`}>
          Saltar al contenido
        </a>
        <header className="ui-shell__header">
          <div className="ui-shell__inner ui-row" style={{ justifyContent: 'space-between' }}>
            <a className="ui-shell__brand" href={hrefRuta('/', BASE_APP)}>
              {marca.nombre}
            </a>
            <AccountSummary />
          </div>
          {nav ? <div className="ui-shell__inner">{nav}</div> : null}
        </header>
        <main id={idContenido} tabIndex={-1} className="ui-shell__main">
          {children}
        </main>
        <footer className="ui-shell__footer">
          <div className="ui-shell__inner ui-stack">
            <p style={{ margin: 0 }}>{marca.pie}</p>
            {marca.enlaces.length > 0 ? (
              <nav aria-label="Pie del sitio">
                <ul className="ui-nav">
                  {marca.enlaces.map((enlace) => (
                    <li key={enlace.href}>
                      <a className="ui-nav__item" href={hrefConBase(enlace.href)}>
                        {enlace.etiqueta}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>
        </footer>
      </div>
    </div>
  )
}
