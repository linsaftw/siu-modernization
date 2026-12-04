import { useMemo, useRef, useState, type FormEvent } from 'react'
import { apiAcceso, ErrorApi } from '../api/alumnoApi'
import { evaluarClave, LONGITUD_MAXIMA_CLAVE } from '../dominio/clave'
import { AvisoEstado, CampoTexto, ResumenErrores, type ErroresResumen } from '../componentes/CamposAccesibles'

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
  const [resumen, setResumen] = useState<ErroresResumen | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const campo = useRef<HTMLInputElement>(null)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    const texto = identificador.trim()
    if (!texto) {
      setResumen({ titulo: 'Revisá el dato para continuar', items: [{ id: 'rec-identificador', texto: 'Ingresá tu DNI o tu correo electrónico.' }] })
      window.setTimeout(() => document.getElementById('resumen-errores')?.focus(), 0)
      return
    }
    setResumen(null)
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
      <main className="alumno-pagina" id="contenido-principal">
        <section className="tarjeta" aria-labelledby="titulo-enviado">
          <h1 id="titulo-enviado" tabIndex={-1}>
            Revisá tu correo
          </h1>
          <AvisoEstado tipo="exito">{MENSAJE_NEUTRO_RECUPERACION}</AvisoEstado>
          <p>
            Si no te llega en unos minutos, revisá la carpeta de spam. También podés pedir otro enlace desde esta misma
            pantalla.
          </p>
          <button type="button" className="boton boton--secundario" onClick={() => setEnviado(false)}>
            Pedir otro enlace
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="alumno-pagina" id="contenido-principal">
      <header className="alumno-encabezado">
        <p className="alumno-encabezado__marca">Campus Abierto Demo</p>
        <h1>Recuperar el acceso</h1>
        <p className="alumno-encabezado__ayuda">
          Ingresá tu DNI o tu correo. Te enviamos un enlace para crear una clave nueva.
        </p>
      </header>

      <ResumenErrores resumen={resumen} />
      {error ? <AvisoEstado tipo="alerta">{error}</AvisoEstado> : null}

      <form className="tarjeta formulario" onSubmit={enviar} noValidate aria-labelledby="titulo-form-rec">
        <h2 id="titulo-form-rec" className="sr-only">
          Datos para recuperar el acceso
        </h2>
        <CampoTexto
          ref={campo}
          id="rec-identificador"
          etiqueta="DNI o correo electrónico"
          ayuda="Sin puntos en el DNI."
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={identificador}
          obligatorio
          onChange={(e) => setIdentificador(e.target.value)}
        />
        <div className="acciones">
          <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>
            {enviando ? 'Enviando…' : 'Enviar enlace'}
          </button>
        </div>
      </form>
    </main>
  )
}

function RestablecerClave({ token }: { token: string }) {
  const [clave, setClave] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [resumen, setResumen] = useState<ErroresResumen | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [estado, setEstado] = useState<'editando' | 'enviando' | 'listo'>('editando')
  const requisitos = useMemo(() => evaluarClave(clave), [clave])
  const todosCumplen = requisitos.every((r) => r.cumple)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (estado === 'enviando') return
    const items: { id: string; texto: string }[] = []
    if (!todosCumplen) items.push({ id: 'rec-clave', texto: 'La clave todavía no cumple los requisitos.' })
    if (clave !== confirmacion) items.push({ id: 'rec-confirmacion', texto: 'Las claves no coinciden.' })
    if (items.length > 0) {
      setResumen({ titulo: 'Revisá la clave para continuar', items })
      window.setTimeout(() => document.getElementById('resumen-errores')?.focus(), 0)
      return
    }
    setResumen(null)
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
      <main className="alumno-pagina" id="contenido-principal">
        <section className="tarjeta" aria-labelledby="titulo-listo">
          <h1 id="titulo-listo" tabIndex={-1}>
            Clave actualizada
          </h1>
          <AvisoEstado tipo="exito">Ya podés ingresar con tu clave nueva.</AvisoEstado>
          <a className="boton" href="/ingresar">
            Ir a ingresar
          </a>
        </section>
      </main>
    )
  }

  return (
    <main className="alumno-pagina" id="contenido-principal">
      <header className="alumno-encabezado">
        <p className="alumno-encabezado__marca">Campus Abierto Demo</p>
        <h1>Crear una clave nueva</h1>
      </header>

      <ResumenErrores resumen={resumen} />
      {error ? (
        <AvisoEstado tipo="alerta">
          {error} <a href="/recuperar-acceso">Pedir enlace nuevo</a>
        </AvisoEstado>
      ) : null}

      <form className="tarjeta formulario" onSubmit={enviar} noValidate aria-labelledby="titulo-form-clave">
        <h2 id="titulo-form-clave" className="sr-only">
          Clave nueva
        </h2>
        <CampoTexto
          id="rec-clave"
          etiqueta="Clave nueva"
          type="password"
          autoComplete="new-password"
          maxLength={LONGITUD_MAXIMA_CLAVE}
          value={clave}
          obligatorio
          error={resumen?.items.find((i) => i.id === 'rec-clave') ? 'Todavía no cumple los requisitos.' : undefined}
          onChange={(e) => setClave(e.target.value)}
        />
        <ul className="requisitos" aria-label="Requisitos de la clave">
          {requisitos.map((r) => (
            <li key={r.id} className={r.cumple ? 'requisitos__ok' : 'requisitos__pendiente'}>
              <span className="sr-only">{r.cumple ? 'Cumplido: ' : 'Pendiente: '}</span>
              {r.texto}
            </li>
          ))}
        </ul>
        <CampoTexto
          id="rec-confirmacion"
          etiqueta="Repetí la clave"
          type="password"
          autoComplete="new-password"
          maxLength={LONGITUD_MAXIMA_CLAVE}
          value={confirmacion}
          obligatorio
          error={confirmacion && confirmacion !== clave ? 'Las claves no coinciden.' : undefined}
          onChange={(e) => setConfirmacion(e.target.value)}
        />
        <div className="acciones">
          <button type="submit" className="boton" disabled={estado === 'enviando'} aria-busy={estado === 'enviando'}>
            {estado === 'enviando' ? 'Guardando…' : 'Guardar clave nueva'}
          </button>
        </div>
      </form>
    </main>
  )
}
