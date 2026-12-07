import { useMemo, useState, type FormEvent } from 'react'
import { apiAcceso, ErrorApi } from '../api/alumnoApi'
import { evaluarClave, LONGITUD_MAXIMA_CLAVE } from '../dominio/clave'
import { BASE_APP, hrefRuta } from '../../acceso/rutas'
import { Button, FormField, PageHeader, Panel, PortalShell, Status } from '../../../ui'

/** Mensaje idéntico exista o no la cuenta: evita enumerar usuarios (G04). */
export const MENSAJE_NEUTRO_RECUPERACION =
  'Si los datos corresponden a una cuenta del campus, te enviamos un enlace para crear una clave nueva. El enlace vence en 30 minutos y sirve una sola vez.'

interface Props {
  /** Token del enlace recibido por correo. Si no se pasa, se lee de ?token= en la URL. */
  token?: string
}

export default function RecuperacionAccesoPage({ token: tokenProp }: Props) {
  const token = tokenProp ?? new URLSearchParams(window.location.search).get('token') ?? ''
  return token ? <RestablecerClave token={token} /> : <SolicitarRecuperacion />
}

function SolicitarRecuperacion() {
  const [identificador, setIdentificador] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [faltaDato, setFaltaDato] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    const texto = identificador.trim()
    if (!texto) {
      setFaltaDato(true)
      return
    }
    setFaltaDato(false)
    setError(null)
    setEnviando(true)
    try {
      await apiAcceso.solicitarRecuperacion(texto)
      setEnviado(true) // mismo mensaje en todos los casos
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 429) {
        const espera = e.reintentarEn ? ` Esperá ${Math.ceil(e.reintentarEn / 60)} minutos.` : ' Esperá unos minutos.'
        setError(`Hiciste demasiados intentos.${espera}`)
      } else {
        setError(e instanceof ErrorApi ? e.message : 'No pudimos procesar tu pedido. Probá de nuevo.')
      }
    } finally {
      setEnviando(false)
    }
  }

  if (enviado) {
    return (
      <PortalShell>
        <PageHeader titulo="Revisá tu correo" />
        <Panel titulo="Enlace enviado">
          <Status tipo="exito">{MENSAJE_NEUTRO_RECUPERACION}</Status>
          <p>
            Si no te llega en unos minutos, revisá la carpeta de spam. También podés pedir otro enlace desde esta misma
            pantalla.
          </p>
          <Button variante="secundario" onClick={() => setEnviado(false)}>
            Pedir otro enlace
          </Button>
        </Panel>
      </PortalShell>
    )
  }

  return (
    <PortalShell>
      <PageHeader
        titulo="Recuperar el acceso"
        descripcion="Ingresá tu DNI o tu correo. Te enviamos un enlace para crear una clave nueva."
      />
      <Panel titulo="Datos para recuperar el acceso">
        <form onSubmit={enviar} noValidate className="ui-stack">
          {error ? <Status tipo="error">{error}</Status> : null}
          <FormField
            etiqueta="DNI o correo electrónico"
            ayuda="Obligatorio. Sin puntos en el DNI."
            error={faltaDato ? 'Ingresá tu DNI o tu correo electrónico.' : null}
          >
            {(control) => (
              <input
                {...control}
                className="ui-field__input"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={identificador}
                required
                onChange={(e) => setIdentificador(e.target.value)}
              />
            )}
          </FormField>
          <div>
            <Button type="submit" disabled={enviando} aria-busy={enviando}>
              {enviando ? 'Enviando…' : 'Enviar enlace'}
            </Button>
          </div>
        </form>
      </Panel>
    </PortalShell>
  )
}

function RestablecerClave({ token }: { token: string }) {
  const [clave, setClave] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [intento, setIntento] = useState(false)
  const [erroresEnvio, setErroresEnvio] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [estado, setEstado] = useState<'editando' | 'enviando' | 'listo'>('editando')
  const requisitos = useMemo(() => evaluarClave(clave), [clave])
  const todosCumplen = requisitos.every((r) => r.cumple)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (estado === 'enviando') return
    const pendientes: string[] = []
    if (!todosCumplen) pendientes.push('La clave todavía no cumple los requisitos.')
    if (clave !== confirmacion) pendientes.push('Las claves no coinciden.')
    setIntento(true)
    setErroresEnvio(pendientes)
    if (pendientes.length > 0) return
    setError(null)
    setEstado('enviando')
    try {
      await apiAcceso.confirmarRecuperacion(token, clave)
      setEstado('listo')
    } catch (e) {
      setEstado('editando')
      if (e instanceof ErrorApi && (e.estado === 400 || e.estado === 410 || e.estado === 404)) {
        setError('El enlace venció, ya se usó o no es válido. Pedí uno nuevo para continuar.')
      } else {
        setError(e instanceof ErrorApi ? e.message : 'No pudimos guardar la clave. Probá de nuevo.')
      }
    }
  }

  if (estado === 'listo') {
    return (
      <PortalShell>
        <PageHeader titulo="Clave actualizada" />
        <Panel titulo="Siguiente paso">
          <Status tipo="exito">Ya podés ingresar con tu clave nueva.</Status>
          <a className="ui-button ui-button--primario" href={hrefRuta('/ingresar', BASE_APP)}>
            Ir a ingresar
          </a>
        </Panel>
      </PortalShell>
    )
  }

  return (
    <PortalShell>
      <PageHeader titulo="Crear una clave nueva" />
      <Panel titulo="Clave nueva">
        <form onSubmit={enviar} noValidate className="ui-stack">
          {erroresEnvio.length > 0 ? <Status tipo="error">{erroresEnvio.join(' ')}</Status> : null}
          {error ? (
            <Status tipo="error">
              {error} <a href={hrefRuta('/recuperar-acceso', BASE_APP)}>Pedir enlace nuevo</a>
            </Status>
          ) : null}
          <FormField
            etiqueta="Clave nueva"
            error={intento && !todosCumplen ? 'Todavía no cumple los requisitos.' : null}
          >
            {(control) => (
              <input
                {...control}
                className="ui-field__input"
                type="password"
                autoComplete="new-password"
                maxLength={LONGITUD_MAXIMA_CLAVE}
                value={clave}
                required
                onChange={(e) => setClave(e.target.value)}
              />
            )}
          </FormField>
          <ul className="requisitos" aria-label="Requisitos de la clave">
            {requisitos.map((r) => (
              <li key={r.id} className={r.cumple ? 'requisitos__ok' : 'requisitos__pendiente'}>
                <span className="sr-only">{r.cumple ? 'Cumplido: ' : 'Pendiente: '}</span>
                {r.texto}
              </li>
            ))}
          </ul>
          <FormField
            etiqueta="Repetí la clave"
            error={confirmacion && confirmacion !== clave ? 'Las claves no coinciden.' : null}
          >
            {(control) => (
              <input
                {...control}
                className="ui-field__input"
                type="password"
                autoComplete="new-password"
                maxLength={LONGITUD_MAXIMA_CLAVE}
                value={confirmacion}
                required
                onChange={(e) => setConfirmacion(e.target.value)}
              />
            )}
          </FormField>
          <div>
            <Button type="submit" disabled={estado === 'enviando'} aria-busy={estado === 'enviando'}>
              {estado === 'enviando' ? 'Guardando…' : 'Guardar clave nueva'}
            </Button>
          </div>
        </form>
      </Panel>
    </PortalShell>
  )
}
