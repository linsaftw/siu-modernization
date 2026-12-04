import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { cabeceraCsrf, olvidarCsrf } from './csrf'

// Pantallas docente/admin: exigen sesión de la API demo. Sin sesión se muestra el ingreso
// con credenciales sintéticas, en lugar de una pantalla con errores HTTP.

const BASE_ACCESO = '/api/demo/v1/acceso'

interface Sesion {
  usuario: string
  rol: string
}

type Estado = { tipo: 'cargando' } | { tipo: 'sin-sesion' } | { tipo: 'activa'; sesion: Sesion }

export function RequiereSesion({ roles, children }: { roles: string[]; children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })

  useEffect(() => {
    let vigente = true
    fetch(`${BASE_ACCESO}/sesion`, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(async (respuesta) => {
        if (!vigente) return
        if (!respuesta.ok) {
          setEstado({ tipo: 'sin-sesion' })
          return
        }
        const sesion = (await respuesta.json()) as Sesion
        setEstado({ tipo: 'activa', sesion })
      })
      .catch(() => {
        if (vigente) setEstado({ tipo: 'sin-sesion' })
      })
    return () => {
      vigente = false
    }
  }, [])

  if (estado.tipo === 'cargando') {
    return (
      <main id="contenido" tabIndex={-1} aria-busy="true">
        <p role="status">Cargando sesión…</p>
      </main>
    )
  }
  if (estado.tipo === 'sin-sesion') {
    return <IngresarPage onIngreso={(sesion) => setEstado({ tipo: 'activa', sesion })} />
  }
  if (!roles.includes(estado.sesion.rol)) {
    return (
      <main id="contenido" tabIndex={-1}>
        <h1>Acceso no permitido</h1>
        <p>Tu rol ({estado.sesion.rol}) no puede ver esta pantalla.</p>
        <p>
          <a href="/ingresar">Ingresar con otra cuenta</a>
        </p>
      </main>
    )
  }
  return <>{children}</>
}

export function IngresarPage({ onIngreso }: { onIngreso?: (sesion: Sesion) => void }) {
  const idUsuario = useId()
  const idClave = useId()
  const idError = useId()
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    if (!usuario.trim() || !clave) {
      setError('Completá usuario y clave.')
      return
    }
    setEnviando(true)
    setError(null)
    try {
      const respuesta = await fetch(`${BASE_ACCESO}/sesiones`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(await cabeceraCsrf()) },
        body: JSON.stringify({ usuario: usuario.trim().toLowerCase(), clave }),
      })
      if (!respuesta.ok) {
        const cuerpo = (await respuesta.json().catch(() => null)) as { mensaje?: string } | null
        setError(cuerpo?.mensaje ?? 'Usuario o clave incorrectos.')
        return
      }
      olvidarCsrf()
      const sesion = (await respuesta.json()) as Sesion
      if (onIngreso) {
        onIngreso(sesion)
      } else {
        window.location.assign('/')
      }
    } catch {
      setError('No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main id="contenido" tabIndex={-1}>
      <h1>Ingresar</h1>
      <p>Cuentas sintéticas del demo. No use datos reales.</p>
      <form className="formulario-ingreso" onSubmit={enviar} noValidate aria-describedby={error ? idError : undefined}>
        <div className="campo">
          <label htmlFor={idUsuario}>Usuario</label>
          <input
            id={idUsuario}
            name="usuario"
            autoComplete="username"
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            required
          />
        </div>
        <div className="campo">
          <label htmlFor={idClave}>Clave</label>
          <input
            id={idClave}
            name="clave"
            type="password"
            autoComplete="current-password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            required
          />
        </div>
        {error && (
          <p id={idError} role="alert" className="error">
            {error}
          </p>
        )}
        <button type="submit" disabled={enviando}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </main>
  )
}
