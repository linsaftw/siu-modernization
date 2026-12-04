import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { apiPreinscripcion, erroresDeCampo, ErrorApi, type BorradorPreinscripcion, type OpcionCarrera, type Recibo, type ResultadoGuardado } from '../api/alumnoApi'
import {
  DATOS_VACIOS,
  PASOS_PREINSCRIPCION,
  ULTIMO_PASO_GUARDABLE,
  primerPasoConErrores,
  validarPaso,
  validarTodo,
  type CampoPreinscripcion,
  type DatosPreinscripcion,
  type ErroresPreinscripcion,
} from '../dominio/preinscripcion'
import { descartarBorrador, guardarBorrador, liberarClaveIdempotencia, obtenerClaveIdempotencia } from '../dominio/borrador'
import { Button, FormField, PageHeader, Panel, PortalShell, Receipt, Status } from '../../../ui'

type CampoCadena =
  | 'apellido'
  | 'nombre'
  | 'numeroDocumento'
  | 'fechaNacimiento'
  | 'correo'
  | 'telefono'
  | 'domicilioCalle'
  | 'domicilioNumero'
  | 'localidad'
  | 'codigoPostal'
  | 'institucionSecundaria'
  | 'anioEgresoSecundario'

type EstadoPantalla = 'editando' | 'enviando' | 'enviado'

function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
}

// Vista de la pagina del wizard: 5 pasos (ver PasoPreinscripcion.java). Un solo h1 via PageHeader.
export default function PreinscripcionPage() {
  const [paso, setPaso] = useState(0)
  const [datos, setDatos] = useState<DatosPreinscripcion>(DATOS_VACIOS)
  const [carreras, setCarreras] = useState<OpcionCarrera[] | null>(null)
  const [errorCarreras, setErrorCarreras] = useState<string | null>(null)
  const [errores, setErrores] = useState<ErroresPreinscripcion>({})
  const [resumen, setResumen] = useState<{ titulo: string; items: { campo: CampoPreinscripcion; texto: string }[] } | null>(null)
  const [errorGlobal, setErrorGlobal] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [estadoGuardado, setEstadoGuardado] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [estado, setEstado] = useState<EstadoPantalla>('editando')
  const [recibo, setRecibo] = useState<Recibo | null>(null)
  const [sucio, setSucio] = useState(false)
  const [cargandoBorrador, setCargandoBorrador] = useState(true)

  // Referencia al borrador del servidor: id y version que vio el cliente por ultima vez.
  const borrador = useRef<{ id: string | null; version: number }>({ id: null, version: 0 })
  // Cola: los guardados y el envio corren de a uno para no mezclar versiones.
  const cola = useRef<Promise<unknown>>(Promise.resolve())
  const inicioPaso = useRef<HTMLParagraphElement>(null)
  const primerFoco = useRef(true)

  const definicion = PASOS_PREINSCRIPCION[paso]
  const esRevision = definicion.clave === 'revision'

  // Carga inicial: catalogo de carreras y borrador activo (fuente de datos personales: solo la API).
  useEffect(() => {
    const controlador = new AbortController()
    apiPreinscripcion
      .carreras(controlador.signal)
      .then(setCarreras)
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setErrorCarreras(e instanceof ErrorApi ? e.message : 'No pudimos cargar las carreras.')
      })
    apiPreinscripcion
      .obtenerBorrador(controlador.signal)
      .then((remoto) => {
        if (!remoto) return
        aplicarBorrador(remoto)
        setAviso('Recuperamos el borrador que dejaste guardado en el campus.')
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setAviso(null)
      })
      .finally(() => setCargandoBorrador(false))
    return () => controlador.abort()
  }, [])

  // Foco al inicio del paso al cambiar de paso (no en la primera carga): lectores de pantalla anuncian el paso.
  useEffect(() => {
    if (primerFoco.current) {
      primerFoco.current = false
      return
    }
    inicioPaso.current?.focus()
  }, [paso])

  // Autosave: solo cuando el usuario edito algo, el paso actual es valido y hay carrera o borrador.
  useEffect(() => {
    if (!sucio || estado !== 'editando' || ocupado || esRevision) return
    if (Object.keys(validarPaso(definicion, datos)).length > 0) return
    if (!borrador.current.id && !datos.carreraId) return
    const indice = paso
    const timer = window.setTimeout(() => {
      setEstadoGuardado('Guardando borrador…')
      encolar(() => guardarPaso(indice, datos))
        .then((r) => {
          if (r.recargado) return
          setEstadoGuardado('Borrador guardado en el campus.')
        })
        .catch((e: unknown) => {
          if (e instanceof ErrorApi && e.estado === 422) {
            setEstadoGuardado('Algún campo todavía no se puede guardar. Revisalo.')
          } else {
            setEstadoGuardado('Sin conexión: se reintentará al volver a editar.')
          }
        })
    }, 800)
    return () => window.clearTimeout(timer)
  }, [datos, sucio, paso, estado, ocupado, esRevision, definicion, datos.carreraId])

  function aplicarBorrador(remoto: BorradorPreinscripcion) {
    borrador.current = { id: remoto.id, version: remoto.version }
    setDatos(remoto.datos)
    setPaso(remoto.pasoIndice)
  }

  function encolar<T>(tarea: () => Promise<T>): Promise<T> {
    const resultado = cola.current.then(tarea)
    cola.current = resultado.catch(() => undefined)
    return resultado
  }

  async function guardarPaso(indice: number, valores: DatosPreinscripcion): Promise<ResultadoGuardado> {
    const r = await apiPreinscripcion.guardarPaso({
      borradorId: borrador.current.id,
      version: borrador.current.version,
      paso: PASOS_PREINSCRIPCION[indice],
      datos: valores,
    })
    borrador.current = { id: r.borrador.id, version: r.borrador.version }
    guardarBorrador(window.localStorage, indice, r.borrador.id)
    return r
  }

  function actualizar<K extends CampoPreinscripcion>(campo: K, valor: DatosPreinscripcion[K]) {
    setDatos((previo) => ({ ...previo, [campo]: valor }))
    setSucio(true)
    setErrores((previo) => {
      if (!previo[campo]) return previo
      const copia = { ...previo }
      delete copia[campo]
      return copia
    })
  }

  function mostrarErrores(erroresNuevos: ErroresPreinscripcion, titulo: string) {
    const items = (Object.keys(erroresNuevos) as CampoPreinscripcion[]).map((campo) => ({
      campo,
      texto: erroresNuevos[campo] ?? '',
    }))
    setErrores(erroresNuevos)
    setResumen(items.length ? { titulo, items } : null)
    setErrorGlobal(null)
    if (items.length) window.setTimeout(() => document.getElementById('resumen-errores')?.focus(), 0)
  }

  function mostrarFallo(e: unknown, mensajeDefecto: string) {
    if (e instanceof ErrorApi && e.estado === 422) {
      const campos = erroresDeCampo(e)
      const primerCampo = Object.keys(campos)[0] as CampoPreinscripcion | undefined
      if (primerCampo) {
        const indice = PASOS_PREINSCRIPCION.findIndex((p) => p.campos.includes(primerCampo))
        if (indice >= 0) setPaso(indice)
        mostrarErrores(campos, 'Revisá estos datos antes de seguir')
        return
      }
    }
    setErrorGlobal(e instanceof ErrorApi ? e.message : mensajeDefecto)
  }

  // Reemplaza el borrador local por el remoto tras un 409 (otra pestaña guardo una version mas nueva).
  function aplicarRecargado(r: ResultadoGuardado) {
    setDatos(r.borrador.datos)
    borrador.current = { id: r.borrador.id, version: r.borrador.version }
    setAviso('Otra pestaña guardó una versión más nueva. Cargamos esa versión: revisá tus datos antes de seguir.')
    setErrores({})
    setResumen(null)
  }

  async function siguiente(evento: FormEvent) {
    evento.preventDefault()
    if (ocupado) return
    const erroresPaso = validarPaso(definicion, datos)
    if (Object.keys(erroresPaso).length > 0) {
      mostrarErrores(erroresPaso, 'Revisá estos datos para seguir')
      return
    }
    setOcupado(true)
    setErrorGlobal(null)
    try {
      const indice = paso
      const r = await encolar(() => guardarPaso(indice, datos))
      if (r.recargado) {
        aplicarRecargado(r)
        return
      }
      setErrores({})
      setResumen(null)
      setAviso(null)
      setSucio(false)
      setPaso(indice + 1)
    } catch (e) {
      mostrarFallo(e, 'No pudimos guardar este paso. Probá de nuevo.')
    } finally {
      setOcupado(false)
    }
  }

  async function enviar() {
    if (ocupado) return
    const erroresTotales = validarTodo(datos)
    if (Object.keys(erroresTotales).length > 0) {
      const indice = primerPasoConErrores(datos)
      if (indice >= 0) setPaso(indice)
      mostrarErrores(erroresTotales, 'Faltan datos para enviar la preinscripción')
      return
    }
    setOcupado(true)
    setEstado('enviando')
    setErrorGlobal(null)
    const clave = obtenerClaveIdempotencia(window.sessionStorage)
    try {
      const resultado = await encolar(async () => {
        // Todos los pasos guardables van primero, con la version vigente del servidor.
        for (let i = 0; i <= ULTIMO_PASO_GUARDABLE; i++) {
          const r = await guardarPaso(i, datos)
          if (r.recargado) return { tipo: 'recargado' as const, r }
        }
        const id = borrador.current.id
        if (!id) throw new ErrorApi(409, 'SIN_BORRADOR', 'No encontramos un borrador para enviar. Empezá de nuevo.')
        const enviado = await apiPreinscripcion.enviar({
          borradorId: id,
          version: borrador.current.version,
          claveIdempotencia: clave,
          carreras: carreras ?? undefined,
        })
        return { tipo: 'enviado' as const, recibo: enviado }
      })
      if (resultado.tipo === 'recargado') {
        aplicarRecargado(resultado.r)
        setEstado('editando')
        return
      }
      setRecibo(resultado.recibo)
      setEstado('enviado')
      descartarBorrador(window.localStorage)
      liberarClaveIdempotencia(window.sessionStorage)
    } catch (e) {
      setEstado('editando')
      if (e instanceof ErrorApi && e.estado >= 400 && e.estado < 500 && e.estado !== 409 && e.estado !== 429) {
        liberarClaveIdempotencia(window.sessionStorage)
      }
      if (e instanceof ErrorApi && e.estado === 409) {
        setErrorGlobal('El borrador cambió en otra sesión. Revisá tus datos y volvé a enviar.')
      } else {
        mostrarFallo(e, 'No pudimos enviar la preinscripción. Probá de nuevo.')
      }
    } finally {
      setOcupado(false)
    }
  }

  const carreraElegida = useMemo(() => carreras?.find((c) => c.id === datos.carreraId), [carreras, datos.carreraId])

  if (estado === 'enviado' && recibo) {
    return (
      <PortalShell>
        <div className="ui-stack">
          <PageHeader titulo="Preinscripción recibida" descripcion="Guardá este número de recibo. Con él podés consultar el estado de tu preinscripción." />
          <Receipt
            titulo="Tu recibo"
            filas={[
              { etiqueta: 'Número de recibo', valor: recibo.numero },
              { etiqueta: 'Carrera', valor: recibo.carrera },
              { etiqueta: 'Fecha y hora', valor: formatearFecha(recibo.emitidoEn) },
              { etiqueta: 'Estado', valor: recibo.estado === 'RECIBIDA' ? 'Recibida' : 'En revisión' },
            ]}
          />
          <div>
            <Button variante="secundario" onClick={() => window.print()}>
              Imprimir recibo
            </Button>
          </div>
        </div>
      </PortalShell>
    )
  }

  const nombreCarreraElegida = carreras?.find((c) => String(c.id) === String(datos.carreraId))?.nombre

  const texto = (campo: CampoCadena, etiqueta: string, extra: InputHTMLAttributes<HTMLInputElement> = {}, ayuda?: string) => (
    <FormField etiqueta={etiqueta} ayuda={ayuda} error={errores[campo]}>
      {(c) => (
        <input
          {...c}
          {...extra}
          className="ui-field__input"
          name={campo}
          value={datos[campo]}
          onChange={(e) => actualizar(campo, e.target.value)}
        />
      )}
    </FormField>
  )

  const seleccion = (campo: 'carreraId' | 'tipoDocumento' | 'turno' | 'tituloSecundario', etiqueta: string, hijos: ReactNode, extra: SelectHTMLAttributes<HTMLSelectElement> = {}) => (
    <FormField etiqueta={etiqueta} error={errores[campo]}>
      {(c) => (
        <select
          {...c}
          {...extra}
          className="ui-field__input"
          name={campo}
          value={campo === 'tituloSecundario' ? valorTitulo(datos.tituloSecundario) : String(datos[campo])}
          onChange={(e) => {
            if (campo === 'tituloSecundario') actualizar(campo, e.target.value === '' ? null : e.target.value === 'si')
            else actualizar(campo, e.target.value as never)
          }}
        >
          {hijos}
        </select>
      )}
    </FormField>
  )

  const acepta = (campo: 'aceptaDatos' | 'aceptaVeracidad', etiqueta: string) => (
    <FormField etiqueta={etiqueta} error={errores[campo]}>
      {(c) => (
        <input {...c} type="checkbox" name={campo} checked={datos[campo]} onChange={(e) => actualizar(campo, e.target.checked)} />
      )}
    </FormField>
  )

  return (
    <PortalShell>
      <div className="ui-stack">
        <PageHeader
          titulo="Preinscripción"
          descripcion="Datos ficticios para demostración. Podés salir y volver: tu borrador se conserva."
        />

        <ol className="ui-steps" aria-label="Pasos de la preinscripción">
          {PASOS_PREINSCRIPCION.map((p, indice) => (
            <li key={p.clave} className="ui-steps__item" aria-current={indice === paso ? 'step' : undefined}>
              {indice + 1}. {p.titulo}
            </li>
          ))}
        </ol>

        {errorCarreras ? <Status tipo="error">{errorCarreras}</Status> : null}
        {errorGlobal ? <Status tipo="error">{errorGlobal}</Status> : null}
        {aviso ? <Status tipo="info">{aviso}</Status> : null}
        {resumen ? (
          <div id="resumen-errores" tabIndex={-1}>
            <Status tipo="error">
              <strong>{resumen.titulo}:</strong>
              <ul>
                {resumen.items.map((item) => (
                  <li key={item.campo}>{item.texto}</li>
                ))}
              </ul>
            </Status>
          </div>
        ) : null}

        <Panel titulo={definicion.titulo}>
          {cargandoBorrador ? <p role="status">Buscando tu borrador…</p> : null}
          <form className="ui-stack" noValidate onSubmit={esRevision ? (e) => e.preventDefault() : siguiente}>
            <p ref={inicioPaso} tabIndex={-1} className="ui-field__ayuda">
              Paso {paso + 1} de {PASOS_PREINSCRIPCION.length}: {definicion.titulo}
            </p>

            {definicion.clave === 'datos_personales' ? (
              <>
                {seleccion(
                  'carreraId',
                  'Carrera',
                  <>
                    <option value="">Elegí una carrera</option>
                    {(carreras ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </>,
                  { required: true },
                )}
                {nombreCarreraElegida ? <p className="carrera-elegida">Carrera elegida: {nombreCarreraElegida}</p> : null}
                {texto('apellido', 'Apellido', { autoComplete: 'family-name', required: true })}
                {texto('nombre', 'Nombre', { autoComplete: 'given-name', required: true })}
                {seleccion(
                  'tipoDocumento',
                  'Tipo de documento',
                  <>
                    <option value="DNI">DNI</option>
                    <option value="PASAPORTE">Pasaporte</option>
                  </>,
                )}
                {texto('numeroDocumento', 'Número de documento', { inputMode: 'numeric', required: true }, 'Sin puntos. Ejemplo: 30123456')}
                {texto('fechaNacimiento', 'Fecha de nacimiento', { type: 'date', autoComplete: 'bday', required: true })}
              </>
            ) : null}

            {definicion.clave === 'contacto' ? (
              <>
                {texto('correo', 'Correo electrónico', { type: 'email', inputMode: 'email', autoComplete: 'email', required: true }, 'Te enviamos avisos y el recibo a esta dirección.')}
                {texto('telefono', 'Teléfono', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', required: true }, 'Con código de área. Ejemplo: +54 11 5555-0100')}
                {texto('domicilioCalle', 'Calle', { autoComplete: 'address-line1', required: true })}
                {texto('domicilioNumero', 'Altura o número', { required: true })}
                {texto('localidad', 'Localidad', { autoComplete: 'address-level2', required: true })}
                {texto('codigoPostal', 'Código postal', { autoComplete: 'postal-code', required: true }, 'Ejemplo: 1648 o C1648ABC')}
              </>
            ) : null}

            {definicion.clave === 'formacion' ? (
              <>
                {seleccion(
                  'turno',
                  'Turno preferido',
                  <>
                    <option value="">Elegí un turno</option>
                    <option value="MANANA">Mañana</option>
                    <option value="TARDE">Tarde</option>
                    <option value="NOCHE">Noche</option>
                    <option value="DISTANCIA">Distancia</option>
                  </>,
                )}
                {seleccion(
                  'tituloSecundario',
                  '¿Tenés título secundario?',
                  <>
                    <option value="">Elegí una opción</option>
                    <option value="si">Sí</option>
                    <option value="no">No</option>
                  </>,
                )}
                {datos.tituloSecundario === true ? (
                  <>
                    {texto('institucionSecundaria', 'Institución donde egresaste', { required: true })}
                    {texto('anioEgresoSecundario', 'Año de egreso', { inputMode: 'numeric', required: true }, 'Cuatro dígitos. Ejemplo: 2019')}
                  </>
                ) : null}
              </>
            ) : null}

            {definicion.clave === 'documentacion' ? (
              <>
                {acepta('aceptaDatos', 'Acepto el tratamiento de mis datos personales para esta preinscripción.')}
                {acepta('aceptaVeracidad', 'Declaro que los datos informados son veraces.')}
                <FormField etiqueta="Observaciones (opcional)" error={errores.observaciones}>
                  {(c) => (
                    <textarea
                      {...c}
                      className="ui-field__input"
                      name="observaciones"
                      rows={3}
                      value={datos.observaciones}
                      onChange={(e) => actualizar('observaciones', e.target.value)}
                    />
                  )}
                </FormField>
              </>
            ) : null}

            {esRevision ? (
              <>
                <Receipt
                  titulo="Así quedan tus datos"
                  filas={[
                    { etiqueta: 'Carrera', valor: carreraElegida?.nombre ?? '—' },
                    { etiqueta: 'Nombre', valor: `${datos.nombre} ${datos.apellido}`.trim() || '—' },
                    { etiqueta: 'Documento', valor: datos.numeroDocumento ? `${datos.tipoDocumento === 'DNI' ? 'DNI' : 'Pasaporte'} ${datos.numeroDocumento}` : '—' },
                    { etiqueta: 'Correo', valor: datos.correo || '—' },
                    { etiqueta: 'Domicilio', valor: [datos.domicilioCalle, datos.domicilioNumero, datos.localidad].filter(Boolean).join(' ') || '—' },
                    { etiqueta: 'Turno', valor: datos.turno || '—' },
                  ]}
                />
                <p className="ui-field__ayuda">
                  Al enviar, la preinscripción queda cerrada y no admite cambios. Podés volver a los pasos anteriores para corregir.
                </p>
              </>
            ) : null}

            <div className="ui-row">
              {paso > 0 ? (
                <Button variante="secundario" disabled={ocupado} onClick={() => setPaso(paso - 1)}>
                  Volver
                </Button>
              ) : null}
              {esRevision ? (
                <Button disabled={ocupado} aria-busy={estado === 'enviando'} onClick={() => void enviar()}>
                  {estado === 'enviando' ? 'Enviando…' : 'Enviar preinscripción'}
                </Button>
              ) : (
                <Button type="submit" disabled={ocupado || cargandoBorrador}>
                  Siguiente
                </Button>
              )}
            </div>
            <p className="ui-field__ayuda" aria-live="polite">
              {estadoGuardado}
            </p>
          </form>
        </Panel>
      </div>
    </PortalShell>
  )
}

function valorTitulo(valor: boolean | null): string {
  if (valor === null) return ''
  return valor ? 'si' : 'no'
}
