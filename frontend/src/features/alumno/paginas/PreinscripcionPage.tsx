import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { apiPreinscripcion, ErrorApi, type OpcionCarrera, type Recibo } from '../api/alumnoApi'
import {
  DATOS_VACIOS,
  PASOS_PREINSCRIPCION,
  normalizarDatos,
  validarPaso,
  validarTodo,
  type CampoPreinscripcion,
  type DatosPreinscripcion,
  type ErroresPreinscripcion,
} from '../dominio/preinscripcion'
import {
  descartarBorrador,
  guardarBorrador,
  leerBorrador,
  liberarClaveIdempotencia,
  obtenerClaveIdempotencia,
} from '../dominio/borrador'
import { AvisoEstado, CampoSelect, CampoTexto, ResumenErrores, type ErroresResumen } from '../componentes/CamposAccesibles'

const ETIQUETA_ID: Record<CampoPreinscripcion, string> = {
  nombre: 'pre-nombre',
  apellido: 'pre-apellido',
  tipoDocumento: 'pre-tipo-doc',
  numeroDocumento: 'pre-num-doc',
  fechaNacimiento: 'pre-nacimiento',
  correo: 'pre-correo',
  telefono: 'pre-telefono',
  domicilioCalle: 'pre-calle',
  domicilioNumero: 'pre-numero',
  localidad: 'pre-localidad',
  codigoPostal: 'pre-cp',
  turno: 'pre-turno',
  carreraId: 'pre-carrera',
  sede: 'pre-sede',
  aceptaDatos: 'pre-acepta-datos',
  aceptaVeracidad: 'pre-acepta-veracidad',
}

type EstadoEnvio = 'editando' | 'enviando' | 'enviado'

function formatearHora(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
}

export default function PreinscripcionPage() {
  // Referencia local (solo paso e id de borrador, sin PII) leída al montar.
  const [borradorLocal] = useState(() => leerBorrador(window.localStorage))
  const [paso, setPaso] = useState(() =>
    borradorLocal ? Math.min(borradorLocal.paso, PASOS_PREINSCRIPCION.length - 1) : 0,
  )
  // Los datos personales nunca vienen de localStorage: siempre se recuperan desde la API.
  const [datos, setDatos] = useState<DatosPreinscripcion>(DATOS_VACIOS)
  const borradorIdRef = useRef<string | null>(borradorLocal?.borradorId ?? null)
  const [errores, setErrores] = useState<ErroresPreinscripcion>({})
  const [resumen, setResumen] = useState<ErroresResumen | null>(null)
  const [carreras, setCarreras] = useState<OpcionCarrera[] | null>(null)
  const [estadoCarreras, setEstadoCarreras] = useState<string | null>(null)
  const [estado, setEstado] = useState<EstadoEnvio>('editando')
  const [recibo, setRecibo] = useState<Recibo | null>(null)
  const [avisoGuardado, setAvisoGuardado] = useState<string | null>(null)
  const [avisoError, setAvisoError] = useState<string | null>(null)
  const [pasoRestaurado, setPasoRestaurado] = useState<string | null>(() =>
    borradorLocal ? `Recuperamos tu borrador guardado a las ${formatearHora(borradorLocal.guardadoEn)}.` : null,
  )
  const tituloPaso = useRef<HTMLHeadingElement>(null)
  const primerRender = useRef(true)
  const timerServidor = useRef<number | undefined>(undefined)

  const pasoActual = PASOS_PREINSCRIPCION[paso]
  const carreraSeleccionada = useMemo(
    () => carreras?.find((c) => c.id === datos.carreraId),
    [carreras, datos.carreraId],
  )

  // Carga inicial: carreras y borrador desde la API (única fuente de datos personales).
  useEffect(() => {
    const controlador = new AbortController()
    apiPreinscripcion
      .carreras(controlador.signal)
      .then(setCarreras)
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setEstadoCarreras(e instanceof ErrorApi ? e.message : 'No pudimos cargar las carreras.')
      })
    apiPreinscripcion
      .obtenerBorrador(controlador.signal)
      .then((remoto) => {
        if (!remoto) return
        borradorIdRef.current = remoto.id
        setDatos({ ...DATOS_VACIOS, ...remoto.datos })
        setPaso(Math.min(remoto.paso, PASOS_PREINSCRIPCION.length - 1))
        setPasoRestaurado('Recuperamos el borrador que dejaste guardado en el campus.')
      })
      .catch(() => undefined)
    return () => controlador.abort()
  }, [])

  // Autosave: el servidor guarda los datos; localStorage solo guarda paso e id (sin PII).
  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false
      return
    }
    if (estado !== 'editando') return
    window.clearTimeout(timerServidor.current)
    timerServidor.current = window.setTimeout(() => {
      setAvisoGuardado('Guardando borrador…')
      apiPreinscripcion
        .guardarBorrador(datos, paso)
        .then((id) => {
          if (id) borradorIdRef.current = id
          guardarBorrador(window.localStorage, paso, borradorIdRef.current)
          setAvisoGuardado('Borrador guardado en el campus.')
        })
        .catch(() => setAvisoGuardado('Sin conexión: se reintentará al volver a editar.'))
    }, 800)
    return () => window.clearTimeout(timerServidor.current)
  }, [datos, paso, estado])

  // Al cambiar de paso, el foco va al título del paso (lectores de pantalla anuncian el cambio).
  const pasoInicial = useRef(true)
  useEffect(() => {
    if (pasoInicial.current) {
      pasoInicial.current = false
      return
    }
    tituloPaso.current?.focus()
  }, [paso])

  function actualizar<K extends CampoPreinscripcion>(campo: K, valor: DatosPreinscripcion[K]) {
    setDatos((previo) => ({ ...previo, [campo]: valor }))
    setErrores((previo) => {
      if (!previo[campo]) return previo
      const copia = { ...previo }
      delete copia[campo]
      return copia
    })
  }

  function resumirErrores(erroresNuevos: ErroresPreinscripcion, titulo: string) {
    const items = (Object.keys(erroresNuevos) as CampoPreinscripcion[]).map((campo) => ({
      id: ETIQUETA_ID[campo],
      texto: erroresNuevos[campo] ?? '',
    }))
    setResumen(items.length ? { titulo, items } : null)
    setErrores(erroresNuevos)
    if (items.length) {
      window.setTimeout(() => document.getElementById('resumen-errores')?.focus(), 0)
    }
  }

  function siguiente(evento: FormEvent) {
    evento.preventDefault()
    const erroresPaso = validarPaso(pasoActual, datos)
    if (Object.keys(erroresPaso).length > 0) {
      resumirErrores(erroresPaso, 'Revisá estos datos para seguir')
      return
    }
    setResumen(null)
    setErrores({})
    setPaso((p) => Math.min(p + 1, PASOS_PREINSCRIPCION.length - 1))
  }

  async function enviar() {
    if (estado === 'enviando') return // evita doble envío
    const erroresTotales = validarTodo(datos)
    if (Object.keys(erroresTotales).length > 0) {
      const primerPaso = PASOS_PREINSCRIPCION.findIndex((p) => p.campos.some((c) => erroresTotales[c]))
      setPaso(primerPaso)
      resumirErrores(erroresTotales, 'Faltan datos para enviar la preinscripción')
      return
    }
    setEstado('enviando')
    setAvisoError(null)
    const clave = obtenerClaveIdempotencia(window.sessionStorage)
    try {
      const resultado = await apiPreinscripcion.enviar(normalizarDatos(datos), clave)
      setRecibo(resultado)
      setEstado('enviado')
      descartarBorrador(window.localStorage)
      liberarClaveIdempotencia(window.sessionStorage)
    } catch (e) {
      setEstado('editando')
      const error = e instanceof ErrorApi ? e : null
      // Errores de validación del servidor no reutilizan la clave; los de red sí, para reintentar sin duplicar.
      if (error && error.estado >= 400 && error.estado < 500 && error.estado !== 409 && error.estado !== 429) {
        liberarClaveIdempotencia(window.sessionStorage)
      }
      setAvisoError(error ? error.message : 'No pudimos enviar la preinscripción. Probá de nuevo.')
    }
  }

  if (estado === 'enviado' && recibo) {
    return (
      <main className="alumno-pagina" id="contenido-principal">
        <section className="tarjeta" aria-labelledby="titulo-recibo">
          <h1 id="titulo-recibo" tabIndex={-1} ref={tituloPaso}>
            Preinscripción recibida
          </h1>
          <p>
            Guardá este número de recibo. Con él podés consultar el estado de tu preinscripción.
          </p>
          <dl className="recibo">
            <dt>Número de recibo</dt>
            <dd data-testid="recibo-numero">{recibo.numero}</dd>
            <dt>Carrera</dt>
            <dd>{recibo.carrera}</dd>
            <dt>Sede</dt>
            <dd>{recibo.sede}</dd>
            <dt>Fecha y hora</dt>
            <dd>{new Date(recibo.emitidoEn).toLocaleString('es-AR')}</dd>
            <dt>Estado</dt>
            <dd>{recibo.estado === 'RECIBIDA' ? 'Recibida' : 'En revisión'}</dd>
          </dl>
          <button type="button" className="boton" onClick={() => window.print()}>
            Imprimir recibo
          </button>
        </section>
      </main>
    )
  }

  const esUltimo = paso === PASOS_PREINSCRIPCION.length - 1

  return (
    <main className="alumno-pagina" id="contenido-principal">
      <header className="alumno-encabezado">
        <p className="alumno-encabezado__marca">Campus Abierto Demo</p>
        <h1 ref={tituloPaso} tabIndex={-1}>
          Preinscripción
        </h1>
        <p className="alumno-encabezado__ayuda">
          Datos ficticios para demostración. Podés salir y volver: tu borrador se conserva.
        </p>
      </header>

      <nav aria-label="Pasos de la preinscripción">
        <ol className="pasos">
          {PASOS_PREINSCRIPCION.map((p, indice) => {
            const actual = indice === paso
            return (
              <li key={p.id} className={`pasos__item ${actual ? 'pasos__item--actual' : ''}`}>
                <span className="pasos__numero" aria-hidden="true">
                  {indice + 1}
                </span>
                <span>
                  {p.titulo}
                  {actual ? <span className="sr-only"> (paso actual)</span> : null}
                </span>
              </li>
            )
          })}
        </ol>
      </nav>

      {pasoRestaurado ? <AvisoEstado tipo="info">{pasoRestaurado}</AvisoEstado> : null}
      <ResumenErrores resumen={resumen} />
      {avisoError ? <AvisoEstado tipo="alerta">{avisoError}</AvisoEstado> : null}

      <form className="tarjeta formulario" onSubmit={siguiente} noValidate aria-labelledby="titulo-paso">
        <h2 id="titulo-paso" className="formulario__titulo">
          {pasoActual.titulo}
        </h2>

        {pasoActual.id === 'personales' ? (
          <>
            <CampoTexto
              id={ETIQUETA_ID.nombre}
              etiqueta="Nombre"
              value={datos.nombre}
              autoComplete="given-name"
              obligatorio
              error={errores.nombre}
              onChange={(e) => actualizar('nombre', e.target.value)}
            />
            <CampoTexto
              id={ETIQUETA_ID.apellido}
              etiqueta="Apellido"
              value={datos.apellido}
              autoComplete="family-name"
              obligatorio
              error={errores.apellido}
              onChange={(e) => actualizar('apellido', e.target.value)}
            />
            <CampoSelect
              id={ETIQUETA_ID.tipoDocumento}
              etiqueta="Tipo de documento"
              value={datos.tipoDocumento}
              obligatorio
              error={errores.tipoDocumento}
              onChange={(e) => actualizar('tipoDocumento', e.target.value as DatosPreinscripcion['tipoDocumento'])}
            >
              <option value="DNI">DNI</option>
              <option value="PASAPORTE">Pasaporte</option>
            </CampoSelect>
            <CampoTexto
              id={ETIQUETA_ID.numeroDocumento}
              etiqueta="Número de documento"
              ayuda="Sin puntos. Ejemplo: 30123456"
              inputMode="numeric"
              value={datos.numeroDocumento}
              obligatorio
              error={errores.numeroDocumento}
              onChange={(e) => actualizar('numeroDocumento', e.target.value)}
            />
            <CampoTexto
              id={ETIQUETA_ID.fechaNacimiento}
              etiqueta="Fecha de nacimiento"
              type="date"
              value={datos.fechaNacimiento}
              autoComplete="bday"
              obligatorio
              error={errores.fechaNacimiento}
              onChange={(e) => actualizar('fechaNacimiento', e.target.value)}
            />
          </>
        ) : null}

        {pasoActual.id === 'contacto' ? (
          <>
            <CampoTexto
              id={ETIQUETA_ID.correo}
              etiqueta="Correo electrónico"
              ayuda="Te enviamos avisos y el recibo a esta dirección."
              type="email"
              inputMode="email"
              autoComplete="email"
              value={datos.correo}
              obligatorio
              error={errores.correo}
              onChange={(e) => actualizar('correo', e.target.value)}
            />
            <CampoTexto
              id={ETIQUETA_ID.telefono}
              etiqueta="Teléfono (opcional)"
              ayuda="Con código de área. Ejemplo: +54 11 5555-0100"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={datos.telefono}
              error={errores.telefono}
              onChange={(e) => actualizar('telefono', e.target.value)}
            />
          </>
        ) : null}

        {pasoActual.id === 'carrera' ? (
          <>
            {estadoCarreras ? <AvisoEstado tipo="alerta">{estadoCarreras}</AvisoEstado> : null}
            {carreras === null && !estadoCarreras ? <p role="status">Cargando carreras…</p> : null}
            {carreras ? (
              <CampoSelect
                id={ETIQUETA_ID.carreraId}
                etiqueta="Carrera"
                value={datos.carreraId}
                obligatorio
                error={errores.carreraId}
                onChange={(e) => {
                  actualizar('carreraId', e.target.value)
                  actualizar('sede', '')
                }}
              >
                <option value="">Elegí una carrera</option>
                {carreras.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </CampoSelect>
            ) : null}
            {carreraSeleccionada ? (
              <CampoSelect
                id={ETIQUETA_ID.sede}
                etiqueta="Sede"
                value={datos.sede}
                obligatorio
                error={errores.sede}
                onChange={(e) => actualizar('sede', e.target.value)}
              >
                <option value="">Elegí una sede</option>
                {carreraSeleccionada.sedes.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </CampoSelect>
            ) : null}
            <ResumenDatos datos={datos} carreras={carreras ?? []} />
          </>
        ) : null}

        <div className="acciones">
          {paso > 0 ? (
            <button type="button" className="boton boton--secundario" onClick={() => setPaso(paso - 1)}>
              Volver
            </button>
          ) : null}
          {esUltimo ? (
            <button
              type="button"
              className="boton"
              disabled={estado === 'enviando'}
              aria-busy={estado === 'enviando'}
              onClick={() => void enviar()}
            >
              {estado === 'enviando' ? 'Enviando…' : 'Enviar preinscripción'}
            </button>
          ) : (
            <button type="submit" className="boton">
              Siguiente
            </button>
          )}
        </div>
        <p className="estado-guardado" aria-live="polite">
          {avisoGuardado}
        </p>
      </form>
    </main>
  )
}

function ResumenDatos({ datos, carreras }: { datos: DatosPreinscripcion; carreras: OpcionCarrera[] }) {
  const nombreCarrera = carreras.find((c) => c.id === datos.carreraId)?.nombre ?? '—'
  return (
    <section aria-labelledby="titulo-resumen" className="resumen-datos">
      <h3 id="titulo-resumen">Así quedan tus datos</h3>
      <dl>
        <dt>Nombre</dt>
        <dd>{`${datos.nombre} ${datos.apellido}`.trim() || '—'}</dd>
        <dt>Documento</dt>
        <dd>{datos.numeroDocumento ? `${datos.tipoDocumento === 'DNI' ? 'DNI' : 'Pasaporte'} ${datos.numeroDocumento}` : '—'}</dd>
        <dt>Correo</dt>
        <dd>{datos.correo || '—'}</dd>
        <dt>Carrera</dt>
        <dd>{nombreCarrera}</dd>
        <dt>Sede</dt>
        <dd>{datos.sede || '—'}</dd>
      </dl>
    </section>
  )
}
