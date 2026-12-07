import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import {
  AccountProvider,
  AuthPanel,
  Button,
  FormField,
  PageHeader,
  PortalShell,
  PublicNav,
  WorkspaceNav,
  type Cuenta,
} from '../../ui'
import { cabeceraCsrf, olvidarCsrf } from './csrf'
import { configuracionAcceso } from './configuracion'
import { itemsPorRol, navegacionPublica } from './navegacion'
import { BASE_APP, hrefRuta } from './rutas'

// Pantallas docente/admin: exigen sesión de la API demo. Sin sesión se muestra el ingreso
// con credenciales sintéticas, en lugar de una pantalla con errores HTTP.

const BASE_ACCESO = '/api/demo/v1/acceso'

interface Sesion {
  usuario: string
  rol: string
}

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'sin-sesion' }
  | { tipo: 'error-red' }
  | { tipo: 'activa'; sesion: Sesion }

export function RequiereSesion({ roles, ruta, children }: { roles: string[]; ruta: string; children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)
  const idError = useId()

  useEffect(() => {
    let vigente = true
    fetch(`${BASE_ACCESO}/sesion`, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(async (respuesta) => {
        if (!vigente) return
        // 401 vence la sesion: se vuelve al ingreso (no se trata como 200 vacio).
        if (respuesta.status === 401) {
          setEstado({ tipo: 'sin-sesion' })
          return
        }
        // Un fallo de red o del servidor no es una sesion vencida: se ofrece reintento.
        if (!respuesta.ok) {
          setEstado({ tipo: 'error-red' })
          return
        }
        try {
          const sesion = (await respuesta.json()) as Sesion
          if (vigente) setEstado({ tipo: 'activa', sesion })
        } catch {
          if (vigente) setEstado({ tipo: 'error-red' })
        }
      })
      .catch(() => {
        if (vigente) setEstado({ tipo: 'error-red' })
      })
    return () => {
      vigente = false
    }
  }, [intento])

  if (estado.tipo === 'cargando') {
    return (
      <PortalShell>
        <p role="status">Cargando sesión…</p>
      </PortalShell>
    )
  }
  if (estado.tipo === 'sin-sesion') {
    return <IngresarPage onIngreso={(sesion) => setEstado({ tipo: 'activa', sesion })} />
  }
  if (estado.tipo === 'error-red') {
    return (
      <PortalShell idContenido="contenido-error-sesion">
        <section aria-labelledby={idError}>
          <h1 id={idError}>No pudimos verificar tu sesión</h1>
          <p role="alert">
            Hay un problema de conexión con el servidor. No enviamos tus datos ni salimos del portal. Revisá tu conexión
            e intentá de nuevo.
          </p>
          <p>
            <Button onClick={() => setIntento((n) => n + 1)}>Reintentar</Button>
          </p>
        </section>
      </PortalShell>
    )
  }
  if (!roles.includes(estado.sesion.rol)) {
    return (
      <PortalShell>
        <h1>Acceso no permitido</h1>
        <p>Tu rol ({estado.sesion.rol}) no puede ver esta pantalla.</p>
        <p>
          <a href={hrefRuta('/ingresar', BASE_APP)}>Ingresar con otra cuenta</a>
        </p>
      </PortalShell>
    )
  }
  const cuenta: Cuenta = { nombre: estado.sesion.usuario, rol: estado.sesion.rol }
  const items = itemsPorRol(estado.sesion.rol).map((item) => ({ ...item, href: hrefRuta(item.href, BASE_APP) }))
  return (
    <AccountProvider cuenta={cuenta}>
      <PortalShell
        nav={
          items.length > 0 ? (
            <WorkspaceNav items={items} actualId={ruta} etiqueta="Pantallas de trabajo" />
          ) : undefined
        }
      >
        {children}
      </PortalShell>
    </AccountProvider>
  )
}

export function IngresarPage({ onIngreso }: { onIngreso?: (sesion: Sesion) => void }) {
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const config = configuracionAcceso()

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
        window.location.assign(hrefRuta('/', BASE_APP))
      }
    } catch {
      setError('No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <PortalShell nav={<PublicNav enlaces={navegacionPublica(BASE_APP)} rutaActual={hrefRuta('/ingresar', BASE_APP)} />}>
      <PageHeader titulo="Ingresar" descripcion="Cuentas sintéticas del demo. No use datos reales." />
      <AuthPanel titulo="Datos de acceso" accion="Ingresar" onEnviar={enviar} error={error} pendiente={enviando}>
        <FormField etiqueta="Usuario">
          {(control) => (
            <input
              {...control}
              className="ui-field__input"
              name="usuario"
              autoComplete="username"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              required
            />
          )}
        </FormField>
        <FormField etiqueta="Clave">
          {(control) => (
            <input
              {...control}
              className="ui-field__input"
              name="clave"
              type="password"
              autoComplete="current-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              required
            />
          )}
        </FormField>
      </AuthPanel>
      {config.proveedoresSso.length > 0 ? (
        <div className="ui-stack">
          {config.proveedoresSso.map((proveedor) => (
            <a key={proveedor.id} className="ui-button ui-button--secundario" href={hrefRuta(proveedor.inicio, BASE_APP)}>
              Ingresar con {proveedor.etiqueta}
            </a>
          ))}
        </div>
      ) : null}
      <p>
        <a href={hrefRuta(config.rutaRecuperacion, BASE_APP)}>¿No puede ingresar? Recuperar el acceso</a>
      </p>
    </PortalShell>
  )
}
