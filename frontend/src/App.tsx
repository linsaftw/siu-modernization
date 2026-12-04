import { useEffect, useState, type ReactNode } from 'react'
import './App.css'
import './features/alumno'
import PreinscripcionPage from './features/alumno/paginas/PreinscripcionPage'
import InscripcionPage from './features/alumno/paginas/InscripcionPage'
import NotasPage from './features/alumno/paginas/NotasPage'
import RecuperacionAccesoPage from './features/alumno/paginas/RecuperacionAccesoPage'
import { IngresarPage, RequiereSesion } from './features/acceso/sesion'
import { BASE_APP, hrefRuta, rutaDesdePathname } from './features/acceso/rutas'
import { navegacionPublica } from './features/acceso/navegacion'
import NotasActa from './features/docente/NotasActa'
import Oferta from './features/docente/Oferta'
import Araucano from './features/admin/Araucano'
import Pagos from './features/admin/Pagos'
import Simulador from './features/admin/Simulador'
import Tablero from './features/admin/Tablero'
import FactoryPanel from './features/factory/FactoryPanel'
import CurriculaAlumno from './features/curricula/CurriculaAlumno'
import InteropPage from './features/interop/InteropPage'
import KnowledgePage from './features/knowledge/KnowledgePage'
import PlanningPage from './features/planning/PlanningPage'
import { MARCA_DEMO, PageHeader, PortalShell, PublicNav } from './ui'

// Mapa de rutas sin router externo. Las rutas se comparan sin base path; los href llevan la base (BASE_URL).
// Las pantallas del shell publico y de trabajo usan PortalShell (un solo main). Las pantallas de
// preinscripcion/inscripcion/notas/recuperacion dibujan su propio main y van "crudas" con skip-link propio.

const ENLACES: { ruta: string; etiqueta: string }[] = [
  { ruta: '/preinscripcion', etiqueta: 'Preinscripción' },
  { ruta: '/inscripcion', etiqueta: 'Inscripción a materias' },
  { ruta: '/notas', etiqueta: 'Mis notas' },
  { ruta: '/curricula', etiqueta: 'Plan de estudios y correlativas' },
  { ruta: '/recuperar-acceso', etiqueta: 'Recuperar el acceso' },
  { ruta: '/docente/oferta', etiqueta: 'Mi oferta docente' },
  { ruta: '/docente/comisiones/c1/acta', etiqueta: 'Acta de calificaciones' },
  { ruta: '/admin/tablero', etiqueta: 'Tablero de gestión' },
  { ruta: '/admin/simulador', etiqueta: 'Simulador de oferta' },
  { ruta: '/admin/araucano', etiqueta: 'Salida Araucano' },
  { ruta: '/admin/pagos', etiqueta: 'Pagos y conciliación' },
  { ruta: '/interop', etiqueta: 'Interoperabilidad' },
]

function rutaActual(): string {
  return rutaDesdePathname(window.location.pathname, BASE_APP)
}

function NavPublica({ ruta }: { ruta: string }) {
  return <PublicNav enlaces={navegacionPublica(BASE_APP)} rutaActual={hrefRuta(ruta, BASE_APP)} />
}

function Inicio() {
  return (
    <PortalShell nav={<NavPublica ruta="/" />}>
      <PageHeader titulo={MARCA_DEMO.nombre} descripcion="Datos sintéticos. Elija una pantalla:" />
      <ul>
        {ENLACES.map((e) => (
          <li key={e.ruta}>
            <a href={hrefRuta(e.ruta, BASE_APP)}>{e.etiqueta}</a>
          </li>
        ))}
      </ul>
    </PortalShell>
  )
}

function NoEncontrada() {
  return (
    <PortalShell nav={<NavPublica ruta="/" />}>
      <h1>Página no encontrada</h1>
      <p>
        La dirección no existe. Volver al <a href={hrefRuta('/', BASE_APP)}>inicio</a>.
      </p>
    </PortalShell>
  )
}

// Pantalla que dibuja su propio main: solo se agrega el skip-link.
function Cruda({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="saltar-contenido" href="#contenido">
        Saltar al contenido
      </a>
      {children}
    </>
  )
}

const DOCENTE = ['DOCENTE', 'ADMIN']
const ADMIN = ['ADMIN']
const ANALISTA = ['ANALISTA', 'ADMIN']

function resolver(ruta: string): ReactNode {
  const acta = /^\/docente\/comisiones\/([^/]+)\/acta$/.exec(ruta)
  if (acta)
    return (
      <RequiereSesion roles={DOCENTE} ruta={ruta}>
        <NotasActa key={acta[1]} comisionId={decodeURIComponent(acta[1])} />
      </RequiereSesion>
    )
  switch (ruta) {
    case '/':
      return <Inicio />
    case '/ingresar':
      return <IngresarPage />
    case '/preinscripcion':
      return (
        <Cruda>
          <PreinscripcionPage />
        </Cruda>
      )
    case '/inscripcion':
      return (
        <Cruda>
          <InscripcionPage />
        </Cruda>
      )
    case '/notas':
      return (
        <Cruda>
          <NotasPage />
        </Cruda>
      )
    case '/curricula':
      return (
        <PortalShell nav={<NavPublica ruta="/curricula" />}>
          <CurriculaAlumno />
        </PortalShell>
      )
    case '/recuperar-acceso':
      return (
        <Cruda>
          <RecuperacionAccesoPage />
        </Cruda>
      )
    case '/interop':
      return (
        <RequiereSesion roles={ANALISTA} ruta={ruta}>
          <InteropPage />
        </RequiereSesion>
      )
    case '/docente/oferta':
      return (
        <RequiereSesion roles={DOCENTE} ruta={ruta}>
          <Oferta />
        </RequiereSesion>
      )
    case '/admin/tablero':
      return (
        <RequiereSesion roles={ANALISTA} ruta={ruta}>
          <Tablero />
        </RequiereSesion>
      )
    case '/admin/simulador':
      return (
        <RequiereSesion roles={ADMIN} ruta={ruta}>
          <Simulador />
        </RequiereSesion>
      )
    case '/admin/araucano':
      return (
        <RequiereSesion roles={ADMIN} ruta={ruta}>
          <Araucano />
        </RequiereSesion>
      )
    case '/knowledge':
      return (
        <RequiereSesion roles={['DOCENTE', 'ADMIN', 'ANALISTA']} ruta={ruta}>
          <KnowledgePage />
        </RequiereSesion>
      )
    case '/admin/pagos':
      return (
        <RequiereSesion roles={ADMIN} ruta={ruta}>
          <Pagos />
        </RequiereSesion>
      )
    case '/admin/fabrica':
      return (
        <RequiereSesion roles={ADMIN} ruta={ruta}>
          <FactoryPanel />
        </RequiereSesion>
      )
    case '/planning':
      return (
        <RequiereSesion roles={ANALISTA} ruta={ruta}>
          <PlanningPage />
        </RequiereSesion>
      )
    default:
      return <NoEncontrada />
  }
}

function App() {
  const [ruta, setRuta] = useState(rutaActual)

  useEffect(() => {
    const alNavegar = () => setRuta(rutaActual())
    window.addEventListener('popstate', alNavegar)
    return () => window.removeEventListener('popstate', alNavegar)
  }, [])

  return resolver(ruta)
}

export default App
