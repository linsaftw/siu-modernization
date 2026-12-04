// Pantalla del modulo knowledge: radar academico, biblioteca con DOI, consulta con citas o abstencion,
// cola de revision de aportes, retractacion y cuotas visibles. Datos sinteticos.
import { useId, useMemo, useState, type FormEvent } from 'react'
import {
  buscar,
  crearAporte,
  crearEdicion,
  ingerirFuentes,
  mensajeErrorKnowledge,
  responder,
  retractarAporte,
  revisarAporte,
  type AporteDto,
  type ClaimDto,
  type FragmentoDto,
  type RegistroFuenteDto,
  type RespuestaDto,
} from './api'
import {
  DECISIONES,
  ETIQUETA_SCOPE,
  LICENCIAS_APORTE,
  LIMITES_REFERENCIA,
  MAX_APORTE,
  MAX_CONSULTA,
  MAX_REGISTROS,
  ORIGENES,
  RETRACTACIONES,
  SCOPES,
  VERSIONES,
  agruparRadar,
  cuotaVisible,
  etiquetaRespuesta,
  filtrarBiblioteca,
  puedeRevisar,
  validarDoi,
  type Scope,
} from './logica'
import './knowledge.css'

type FuenteLocal = RegistroFuenteDto & { id: string; disciplina: string }

type AporteLocal = {
  id: string
  body: string
  estado: string
  revision: number
  autorId: string
}

type Mensaje = { tipo: 'ok' | 'error'; texto: string } | undefined

type Consumo = { llamadas: number; respuestas429: number }

let contador = 0
function nuevoId(prefijo: string): string {
  contador += 1
  return `${prefijo}-${Date.now().toString(36)}-${contador}`
}

export default function KnowledgePage() {
  const idScope = useId()
  const [scope, setScope] = useState<Scope>('INSTITUTION')
  const [scopeId, setScopeId] = useState('inst-demo')
  const [memberId, setMemberId] = useState('')
  const [disciplina, setDisciplina] = useState('Ciencias')
  const [fuentes, setFuentes] = useState<FuenteLocal[]>([])
  const [aportes, setAportes] = useState<AporteLocal[]>([])
  const [consumo, setConsumo] = useState<Consumo>({ llamadas: 0, respuestas429: 0 })
  const [mensaje, setMensaje] = useState<Mensaje>(undefined)
  const [estadoSesion, setEstadoSesion] = useState(false)

  const cuota = cuotaVisible(LIMITES_REFERENCIA.llamadasDia, consumo.llamadas)

  function registrar(e: unknown) {
    const status = e instanceof Error && 'status' in e ? (e as { status: number }).status : 0
    if (status === 401) setEstadoSesion(true)
    setMensaje({ tipo: 'error', texto: mensajeErrorKnowledge(e) })
  }

  return (
    <main id="contenido" className="kn" aria-labelledby="kn-titulo">
      <header className="kn__cabecera">
        <h1 id="kn-titulo">Conocimiento académico</h1>
        <p>Datos sintéticos. Las respuestas citan solo fuentes autorizadas para el alcance elegido.</p>
        <nav aria-label="Secciones de conocimiento" className="kn__ancla">
          <a href="#kn-alcance">Alcance</a>
          <a href="#kn-radar">Radar</a>
          <a href="#kn-biblioteca">Biblioteca</a>
          <a href="#kn-consulta">Consulta</a>
          <a href="#kn-aportes">Aportes</a>
          <a href="#kn-cuotas">Cuotas</a>
        </nav>
      </header>

      {estadoSesion && (
        <div role="alert" className="kn__aviso">
          La sesión venció. <a href="/ingresar">Volver a ingresar</a>.
        </div>
      )}

      <section id="kn-alcance" className="kn__panel" aria-labelledby={`${idScope}-t`}>
        <h2 id={`${idScope}-t`}>Alcance</h2>
        <fieldset className="kn__scopes">
          <legend>Scope de trabajo</legend>
          {SCOPES.map((s) => (
            <label key={s} className="kn__opcion">
              <input type="radio" name="scope" value={s} checked={scope === s} onChange={() => setScope(s)} />
              {ETIQUETA_SCOPE[s]} <span className="kn__codigo">({s})</span>
            </label>
          ))}
        </fieldset>
        <div className="kn__campos">
          <label className="kn__campo">
            <span>Identificador del scope</span>
            <input value={scopeId} maxLength={64} onChange={(e) => setScopeId(e.target.value)} />
          </label>
          <label className="kn__campo">
            <span>Mi identificador de miembro</span>
            <input value={memberId} maxLength={64} onChange={(e) => setMemberId(e.target.value)} />
          </label>
          <label className="kn__campo">
            <span>Disciplina</span>
            <input value={disciplina} maxLength={64} onChange={(e) => setDisciplina(e.target.value)} />
          </label>
        </div>
      </section>

      {mensaje && (
        <p role="status" aria-live="polite" className={`kn__mensaje kn__mensaje--${mensaje.tipo}`}>
          {mensaje.texto}
        </p>
      )}

      <div className="kn__grilla">
        <RadarPanel fuentes={fuentes} disciplina={disciplina} scope={scope} scopeId={scopeId} onError={registrar} onOk={setMensaje} />
        <BibliotecaPanel
          fuentes={fuentes}
          setFuentes={setFuentes}
          scope={scope}
          scopeId={scopeId}
          disciplina={disciplina}
          onError={registrar}
          onOk={setMensaje}
        />
        <ConsultaPanel
          scope={scope}
          scopeId={scopeId}
          onError={registrar}
          onLlamada={(r429) =>
            setConsumo((c) => ({ llamadas: c.llamadas + 1, respuestas429: c.respuestas429 + (r429 ? 1 : 0) }))
          }
        />
        <AportesPanel
          aportes={aportes}
          setAportes={setAportes}
          scope={scope}
          scopeId={scopeId}
          memberId={memberId}
          onError={registrar}
          onOk={setMensaje}
        />
      </div>

      <section id="kn-cuotas" className="kn__panel" aria-labelledby="kn-cuotas-t">
        <h2 id="kn-cuotas-t">Cuotas</h2>
        <p>
          Límite diario de referencia (configurable por entorno): {LIMITES_REFERENCIA.llamadasDia} llamadas y{' '}
          {LIMITES_REFERENCIA.tokensDia.toLocaleString('es')} tokens. El backend no informa el consumo acumulado: se
          muestra lo gastado en esta sesión.
        </p>
        <div className="kn__cuota" role="meter" aria-label="Llamadas a IA usadas en esta sesión" aria-valuemin={0} aria-valuemax={cuota.limite} aria-valuenow={cuota.usado} aria-valuetext={`${cuota.usado} de ${cuota.limite}`}>
          <span style={{ width: `${cuota.porcentajeUsado}%` }} />
        </div>
        <p>
          Llamadas usadas en la sesión: <strong>{cuota.usado}</strong> de {cuota.limite}. Restantes: {cuota.restante}.
          {cuota.agotada && <strong className="kn__alerta"> Cuota agotada.</strong>}
        </p>
        <p>Respuestas rechazadas por cuota (429) en esta sesión: {consumo.respuestas429}.</p>
      </section>
    </main>
  )
}

type PanelProps = {
  scope: Scope
  scopeId: string
  onError: (e: unknown) => void
  onOk: (m: Mensaje) => void
}

function RadarPanel({
  fuentes,
  disciplina,
  scope,
  scopeId,
  onError,
  onOk,
}: PanelProps & { fuentes: FuenteLocal[]; disciplina: string }) {
  const filas = useMemo(() => agruparRadar(fuentes.map((f) => ({ disciplina: f.disciplina, version: f.version }))), [fuentes])
  const [enviando, setEnviando] = useState(false)

  async function crearEd() {
    setEnviando(true)
    try {
      const versiones = fuentes.map((f) => f.doiCrudo)
      const r = await crearEdicion(scope, scopeId, disciplina, versiones)
      onOk({ tipo: 'ok', texto: r.creada === false ? 'Ya existía una edición con esa clave.' : 'Edición creada.' })
    } catch (e) {
      onError(e)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section id="kn-radar" className="kn__panel" aria-labelledby="kn-radar-t">
      <h2 id="kn-radar-t">Radar académico</h2>
      <p>Fuentes cargadas en esta sesión, agrupadas por disciplina y versión.</p>
      {filas.length === 0 ? (
        <p className="kn__vacio">Sin fuentes todavía. Ingresá registros en la biblioteca.</p>
      ) : (
        <div className="kn__tablaWrap">
          <table>
            <caption className="kn__sr">Fuentes por disciplina y versión</caption>
            <thead>
              <tr>
                <th scope="col">Disciplina</th>
                <th scope="col">Total</th>
                {VERSIONES.map((v) => (
                  <th scope="col" key={v}>
                    {v}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.disciplina}>
                  <th scope="row">{f.disciplina}</th>
                  <td>{f.total}</td>
                  {VERSIONES.map((v) => (
                    <td key={v}>{f.porVersion[v] ?? 0}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <button type="button" className="kn__boton" onClick={crearEd} disabled={enviando || fuentes.length === 0}>
        {enviando ? 'Creando edición…' : 'Crear edición con estas fuentes'}
      </button>
    </section>
  )
}

function BibliotecaPanel({
  fuentes,
  setFuentes,
  scope,
  scopeId,
  disciplina,
  onError,
  onOk,
}: PanelProps & {
  fuentes: FuenteLocal[]
  setFuentes: (f: FuenteLocal[] | ((prev: FuenteLocal[]) => FuenteLocal[])) => void
  disciplina: string
}) {
  const [pendientes, setPendientes] = useState<RegistroFuenteDto[]>([])
  const [doi, setDoi] = useState('')
  const [titulo, setTitulo] = useState('')
  const [version, setVersion] = useState<string>('PUBLISHED')
  const [origen, setOrigen] = useState<string>('FIXTURE')
  const [licencia, setLicencia] = useState('CC-BY-4.0')
  const [retractacion, setRetractacion] = useState<string>('NONE')
  const [errorDoi, setErrorDoi] = useState<string | undefined>(undefined)
  const [filtro, setFiltro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const visibles = useMemo(() => filtrarBiblioteca(fuentes, filtro), [fuentes, filtro])

  function agregar(e: FormEvent) {
    e.preventDefault()
    const err = validarDoi(doi)
    setErrorDoi(err)
    if (err || titulo.trim() === '') {
      if (titulo.trim() === '') onOk({ tipo: 'error', texto: 'Ingrese el título de la fuente.' })
      return
    }
    if (pendientes.length >= MAX_REGISTROS) {
      onOk({ tipo: 'error', texto: `Máximo ${MAX_REGISTROS} registros por envío.` })
      return
    }
    setPendientes((p) => [
      ...p,
      { doiCrudo: doi.trim(), version, titulo: titulo.trim(), origen, licencia: licencia.trim(), retractacion },
    ])
    setDoi('')
    setTitulo('')
  }

  async function ingerir() {
    setEnviando(true)
    try {
      const r = await ingerirFuentes(scope, scopeId, disciplina, pendientes)
      const nuevas: FuenteLocal[] = pendientes.map((p) => ({ ...p, id: nuevoId('f'), disciplina }))
      setFuentes((prev) => [...prev, ...nuevas])
      setPendientes([])
      onOk({
        tipo: 'ok',
        texto: `Ingeridas: ${r.versionesNuevas ?? nuevas.length} versiones nuevas, ${r.descartados ?? 0} descartadas.`,
      })
    } catch (e) {
      onError(e)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section id="kn-biblioteca" className="kn__panel" aria-labelledby="kn-bib-t">
      <h2 id="kn-bib-t">Biblioteca de fuentes</h2>
      <p>Solo el rol OWNER del scope puede ingerir fuentes. El DOI se canonicaliza en el servidor.</p>
      <form onSubmit={agregar} className="kn__form" noValidate>
        <div className="kn__campos">
          <label className="kn__campo">
            <span>DOI</span>
            <input
              value={doi}
              onChange={(e) => setDoi(e.target.value)}
              aria-invalid={errorDoi !== undefined}
              aria-describedby={errorDoi ? 'kn-doi-err' : undefined}
              placeholder="10.1000/xyz123"
            />
            {errorDoi && (
              <small id="kn-doi-err" className="kn__error">
                {errorDoi}
              </small>
            )}
          </label>
          <label className="kn__campo">
            <span>Título</span>
            <input value={titulo} maxLength={300} onChange={(e) => setTitulo(e.target.value)} />
          </label>
          <label className="kn__campo">
            <span>Versión</span>
            <select value={version} onChange={(e) => setVersion(e.target.value)}>
              {VERSIONES.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="kn__campo">
            <span>Origen</span>
            <select value={origen} onChange={(e) => setOrigen(e.target.value)}>
              {ORIGENES.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
          <label className="kn__campo">
            <span>Licencia</span>
            <input value={licencia} maxLength={40} onChange={(e) => setLicencia(e.target.value)} />
          </label>
          <label className="kn__campo">
            <span>Retractación</span>
            <select value={retractacion} onChange={(e) => setRetractacion(e.target.value)}>
              {RETRACTACIONES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>
        <button type="submit" className="kn__boton kn__boton--sec">
          Agregar al lote ({pendientes.length}/{MAX_REGISTROS})
        </button>
      </form>

      {pendientes.length > 0 && (
        <div className="kn__lote">
          <p>Lote pendiente de ingesta: {pendientes.length} registro(s).</p>
          <ul>
            {pendientes.map((p, i) => (
              <li key={`${p.doiCrudo}-${i}`}>
                {p.doiCrudo} · {p.titulo} · {p.version}
                <button
                  type="button"
                  className="kn__boton kn__boton--mini"
                  onClick={() => setPendientes((arr) => arr.filter((_, j) => j !== i))}
                  aria-label={`Quitar ${p.doiCrudo} del lote`}
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="kn__boton" onClick={ingerir} disabled={enviando}>
            {enviando ? 'Ingresando…' : 'Ingerir lote'}
          </button>
        </div>
      )}

      <label className="kn__campo">
        <span>Filtrar biblioteca</span>
        <input type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
      </label>
      {visibles.length === 0 ? (
        <p className="kn__vacio">Sin fuentes que mostrar.</p>
      ) : (
        <ul className="kn__lista">
          {visibles.map((f) => (
            <li key={f.id}>
              <strong>{f.titulo}</strong>
              <span className="kn__codigo">{f.doiCrudo}</span>
              <span>
                {f.version} · {f.licencia} · retractación: {f.retractacion}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ConsultaPanel({
  scope,
  scopeId,
  onError,
  onLlamada,
}: Omit<PanelProps, 'onOk'> & {
  onLlamada: (r429: boolean) => void
}) {
  const [consulta, setConsulta] = useState('')
  const [fragmentos, setFragmentos] = useState<FragmentoDto[] | undefined>(undefined)
  const [respuesta, setRespuesta] = useState<RespuestaDto | undefined>(undefined)
  const [cargando, setCargando] = useState<'buscar' | 'responder' | undefined>(undefined)

  const texto = consulta.trim()

  async function ejecutarBuscar() {
    setCargando('buscar')
    try {
      const r = await buscar(scope, scopeId, texto)
      setFragmentos(r.fragmentos ?? [])
    } catch (e) {
      onError(e)
    } finally {
      setCargando(undefined)
    }
  }

  async function ejecutarResponder() {
    setCargando('responder')
    try {
      const r = await responder(scope, scopeId, texto)
      onLlamada(false)
      setRespuesta(r)
    } catch (e) {
      const status = (e as { status?: number }).status
      onLlamada(status === 429)
      onError(e)
    } finally {
      setCargando(undefined)
    }
  }

  return (
    <section id="kn-consulta" className="kn__panel" aria-labelledby="kn-con-t">
      <h2 id="kn-con-t">Consulta</h2>
      <p>La respuesta solo incluye afirmaciones con cita. Si no hay evidencia, el sistema se abstiene.</p>
      <label className="kn__campo">
        <span>Pregunta</span>
        <textarea value={consulta} maxLength={MAX_CONSULTA} rows={3} onChange={(e) => setConsulta(e.target.value)} />
      </label>
      <p className="kn__ayuda">
        {consulta.length}/{MAX_CONSULTA} caracteres
      </p>
      <div className="kn__acciones">
        <button type="button" className="kn__boton kn__boton--sec" onClick={ejecutarBuscar} disabled={texto === '' || cargando !== undefined}>
          {cargando === 'buscar' ? 'Buscando…' : 'Buscar fuentes'}
        </button>
        <button type="button" className="kn__boton" onClick={ejecutarResponder} disabled={texto === '' || cargando !== undefined}>
          {cargando === 'responder' ? 'Consultando…' : 'Preguntar con citas'}
        </button>
      </div>

      <div aria-live="polite" className="kn__resultado">
        {respuesta && <RespuestaView r={respuesta} />}
        {fragmentos && (
          <div>
            <h3>Fragmentos autorizados ({fragmentos.length})</h3>
            {fragmentos.length === 0 ? (
              <p className="kn__vacio">Ningún fragmento autorizado coincide.</p>
            ) : (
              <ul className="kn__lista">
                {fragmentos.map((f, i) => (
                  <li key={f.id ?? i}>
                    <span>{f.texto}</span>
                    {f.doi && <span className="kn__codigo">{f.doi}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function RespuestaView({ r }: { r: RespuestaDto }) {
  return (
    <article className={`kn__respuesta kn__respuesta--${r.estado.toLowerCase()}`} aria-label="Respuesta">
      <h3>{etiquetaRespuesta(r.estado)}</h3>
      {r.estado === 'ABSTAINED' && (
        <p>No hay evidencia suficiente en las fuentes autorizadas para este alcance. No se genera una respuesta.</p>
      )}
      {r.estado === 'ERROR' && <p>{r.motivo ?? 'No se pudo generar la respuesta.'}</p>}
      {r.estado === 'SUPPORTED' && (
        <ol className="kn__claims">
          {(r.claims ?? []).map((c: ClaimDto, i) => (
            <li key={i}>
              {c.texto}{' '}
              {c.citas.map((cita) => (
                <span key={cita} className="kn__cita">
                  [{cita}]
                </span>
              ))}
            </li>
          ))}
        </ol>
      )}
    </article>
  )
}

function AportesPanel({
  aportes,
  setAportes,
  scope,
  scopeId,
  memberId,
  onError,
  onOk,
}: PanelProps & {
  aportes: AporteLocal[]
  setAportes: (f: AporteLocal[] | ((prev: AporteLocal[]) => AporteLocal[])) => void
  memberId: string
}) {
  const [body, setBody] = useState('')
  const [licencia, setLicencia] = useState<string>('CC-BY-4.0')
  const [enviando, setEnviando] = useState(false)

  async function publicar(e: FormEvent) {
    e.preventDefault()
    if (body.trim() === '') {
      onOk({ tipo: 'error', texto: 'El aporte no puede estar vacío.' })
      return
    }
    setEnviando(true)
    try {
      const a: AporteDto = await crearAporte(scope, scopeId, body.trim(), licencia)
      setAportes((prev) => [
        { id: a.id, body: body.trim(), estado: a.estado ?? 'PENDING_REVIEW', revision: a.revision ?? 0, autorId: memberId.trim() },
        ...prev,
      ])
      setBody('')
      onOk({ tipo: 'ok', texto: 'Aporte enviado a revisión.' })
    } catch (err) {
      onError(err)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section id="kn-aportes" className="kn__panel" aria-labelledby="kn-ap-t">
      <h2 id="kn-ap-t">Aportes y cola de revisión</h2>
      <p>Requiere rol CONTRIBUTOR. El revisor debe ser otro miembro que el autor.</p>
      <form onSubmit={publicar} className="kn__form" noValidate>
        <label className="kn__campo">
          <span>Texto del aporte</span>
          <textarea value={body} maxLength={MAX_APORTE} rows={4} onChange={(e) => setBody(e.target.value)} />
        </label>
        <label className="kn__campo">
          <span>Licencia</span>
          <select value={licencia} onChange={(e) => setLicencia(e.target.value)}>
            {LICENCIAS_APORTE.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="kn__boton" disabled={enviando}>
          {enviando ? 'Enviando…' : 'Enviar aporte'}
        </button>
      </form>

      {aportes.length === 0 ? (
        <p className="kn__vacio">Sin aportes en esta sesión.</p>
      ) : (
        <ul className="kn__lista kn__cola">
          {aportes.map((a) => (
            <AporteFila
              key={a.id}
              aporte={a}
              memberId={memberId}
              scope={scope}
              scopeId={scopeId}
              onCambio={(cambio) => setAportes((prev) => prev.map((x) => (x.id === a.id ? { ...x, ...cambio } : x)))}
              onError={onError}
              onOk={onOk}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function AporteFila({
  aporte,
  memberId,
  onCambio,
  onError,
  onOk,
}: {
  aporte: AporteLocal
  memberId: string
  scope: Scope
  scopeId: string
  onCambio: (c: Partial<AporteLocal>) => void
  onError: (e: unknown) => void
  onOk: (m: Mensaje) => void
}) {
  const [decision, setDecision] = useState<string>('APPROVE')
  const [esperada, setEsperada] = useState<number>(aporte.revision)
  const [ocupado, setOcupado] = useState(false)
  const puede = puedeRevisar(aporte.autorId, memberId)
  const esAutor = memberId.trim() !== '' && memberId.trim() === aporte.autorId.trim()

  async function revisar() {
    setOcupado(true)
    try {
      const r = await revisarAporte(aporte.id, decision, esperada)
      onCambio({ estado: r.estado ?? decision, revision: r.revision ?? esperada + 1 })
      setEsperada(r.revision ?? esperada + 1)
      onOk({ tipo: 'ok', texto: `Aporte ${aporte.id} revisado.` })
    } catch (e) {
      onError(e)
    } finally {
      setOcupado(false)
    }
  }

  async function retractar() {
    setOcupado(true)
    try {
      const r = await retractarAporte(aporte.id)
      onCambio({ estado: r.estado ?? 'RETRACTED', revision: r.revision ?? aporte.revision + 1 })
      onOk({ tipo: 'ok', texto: `Aporte ${aporte.id} retractado.` })
    } catch (e) {
      onError(e)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <li className="kn__aporte">
      <p>{aporte.body}</p>
      <p className="kn__codigo">
        {aporte.id} · estado {aporte.estado} · revisión {aporte.revision}
      </p>
      {esAutor && <p className="kn__ayuda">Sos el autor: no podés revisar este aporte.</p>}
      <div className="kn__acciones">
        <label className="kn__campoInline">
          <span>Decisión</span>
          <select value={decision} onChange={(e) => setDecision(e.target.value)} disabled={!puede || ocupado}>
            {DECISIONES.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label className="kn__campoInline">
          <span>Revisión esperada</span>
          <input
            type="number"
            min={0}
            value={esperada}
            onChange={(e) => setEsperada(Math.max(0, Number(e.target.value) || 0))}
            disabled={!puede || ocupado}
          />
        </label>
        <button type="button" className="kn__boton kn__boton--sec" onClick={revisar} disabled={!puede || ocupado}>
          Revisar
        </button>
        <button type="button" className="kn__boton kn__boton--peligro" onClick={retractar} disabled={ocupado}>
          Retractar
        </button>
      </div>
    </li>
  )
}
