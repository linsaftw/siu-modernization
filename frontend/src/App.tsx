import { useEffect, useState, type ReactNode } from 'react'
import './App.css'
import './features/alumno'
import PreinscripcionPage from './features/alumno/paginas/PreinscripcionPage'
import InscripcionPage from './features/alumno/paginas/InscripcionPage'
import NotasPage from './features/alumno/paginas/NotasPage'
import RecuperacionAccesoPage from './features/alumno/paginas/RecuperacionAccesoPage'
import { IngresarPage, RequiereSesion } from './features/acceso/sesion'
import NotasActa from './features/docente/NotasActa'
import Oferta from './features/docente/Oferta'
import Araucano from './features/admin/Araucano'
import Pagos from './features/admin/Pagos'
import Simulador from './features/admin/Simulador'
import Tablero from './features/admin/Tablero'
import CurriculaAlumno from './features/curricula/CurriculaAlumno'
import InteropPage from './features/interop/InteropPage'

// Shell mínimo sin router externo: el mapa de rutas vive aquí y cada pantalla es dueña de su contenido.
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
  return window.location.pathname.replace(/\/+$/, '') || '/'
}

function Pantalla({ children }: { children: ReactNode }) {
  return (
    <main id="contenido" tabIndex={-1}>
      {children}
    </main>
  )
}

function Inicio() {
  return (
    <Pantalla>
      <h1>Campus Abierto Demo</h1>
      <p>Datos sintéticos. Elija una pantalla:</p>
      <ul>
        {ENLACES.map((e) => (
          <li key={e.ruta}>
            <a href={e.ruta}>{e.etiqueta}</a>
          </li>
        ))}
      </ul>
    </Pantalla>
  )
}

function NoEncontrada() {
  return (
    <Pantalla>
      <h1>Página no encontrada</h1>
      <p>
        La dirección no existe. Volver al <a href="/">inicio</a>.
      </p>
    </Pantalla>
  )
}

const DOCENTE = ['DOCENTE', 'ADMIN']
const ADMIN = ['ADMIN']
const ANALISTA = ['ANALISTA', 'ADMIN']

function resolver(ruta: string): ReactNode {
  const acta = /^\/docente\/comisiones\/([^/]+)\/acta$/.exec(ruta)
  if (acta)
    return (
      <RequiereSesion roles={DOCENTE}>
        <NotasActa key={acta[1]} comisionId={decodeURIComponent(acta[1])} />
      </RequiereSesion>
    )
  switch (ruta) {
    case '/':
      return <Inicio />
    case '/ingresar':
      return <IngresarPage />
    case '/preinscripcion':
      return <PreinscripcionPage />
    case '/inscripcion':
      return <InscripcionPage />
    case '/notas':
      return <NotasPage />
    case '/curricula':
      return <CurriculaAlumno />
    case '/recuperar-acceso':
      return <RecuperacionAccesoPage />
    case '/interop':
      return (
        <RequiereSesion roles={ANALISTA}>
          <InteropPage />
        </RequiereSesion>
      )
    case '/docente/oferta':
      return (
        <RequiereSesion roles={DOCENTE}>
          <Oferta />
        </RequiereSesion>
      )
    case '/admin/tablero':
      return (
        <RequiereSesion roles={ADMIN}>
          <Tablero />
        </RequiereSesion>
      )
    case '/admin/simulador':
      return (
        <RequiereSesion roles={ADMIN}>
          <Simulador />
        </RequiereSesion>
      )
    case '/admin/araucano':
      return (
        <RequiereSesion roles={ADMIN}>
          <Araucano />
        </RequiereSesion>
      )
    case '/admin/pagos':
      return (
        <RequiereSesion roles={ADMIN}>
          <Pagos />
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

  return (
    <>
      <a className="saltar-contenido" href="#contenido">
        Saltar al contenido
      </a>
      {resolver(ruta)}
    </>
  )
}

export default App
