// Planificacion: PDI configurable, cohorte, linaje, informe y tiempo neto. Datos sinteticos.
import { useMemo, useState, type FormEvent } from 'react'
import { PageHeader, PortalShell, MARCA_DEMO } from '../../ui'
import {
  aprobarInforme,
  cambiarEstadoInforme,
  crearInforme,
  ErrorPlanning,
  registrarMedicion,
  type Informe,
} from './api'
import {
  calcularRetencion,
  escaparHtml,
  esObsoleto,
  filtrarIndicadores,
  hashCSV,
  informeACSV,
  K_SUPRESION,
  medirTiempoNeto,
  parsearCohorteCSV,
  type GrupoIndicador,
  type Linaje,
  type MetricaInforme,
} from './logica'
import './planning.css'

// Fechas y grupos sintéticos: evidencian reglas ya implementadas en el backend (/corte,
// informes/filtros, informes/supresion y /informes con ETag). Nunca sustituyen datos reales.
const AS_OF_DEMO = '2026-12-07'
const STALE_DIAS_DEMO = 30
const GRUPOS_DEMO: GrupoIndicador[] = [
  { etiqueta: 'MAT', n: 3 },
  { etiqueta: 'DER', n: 12 },
  { etiqueta: 'PSI', n: 8 },
]
const MUESTRA_XSS = `<script>alert('x')</script>`

interface Objetivo {
  id: number
  texto: string
  meta: string
  fuente: string
}

/** Lista de objetivos PDI. Arranca vacia: no se inventan metas. */
function PdiObjetivos({ objetivos, onCambio }: { objetivos: Objetivo[]; onCambio: (o: Objetivo[]) => void }) {
  const [texto, setTexto] = useState('')
  const [meta, setMeta] = useState('')
  const [fuente, setFuente] = useState('')
  const agregar = (e: FormEvent) => {
    e.preventDefault()
    if (texto.trim() === '') return
    onCambio([...objetivos, { id: Date.now(), texto: texto.trim(), meta: meta.trim(), fuente: fuente.trim() }])
    setTexto('')
    setMeta('')
    setFuente('')
  }
  return (
    <section aria-labelledby="pdi-titulo" className="planning-seccion">
      <h2 id="pdi-titulo">PDI UNTREF: objetivos configurables</h2>
      <p className="planning-ayuda">Cargue sus objetivos y metas oficiales. Sin meta cargada, el objetivo queda sin medir.</p>
      <p className="planning-linaje">Fuente del objetivo PDI: se declara la procedencia de cada objetivo; sin fuente queda UNKNOWN.</p>
      <p className="planning-linaje">Estado de la meta PDI: UNKNOWN si no hay meta; REGISTRADA si se cargó, pendiente de medición.</p>
      {objetivos.length === 0 ? (
        <p className="planning-vacio">No hay objetivos cargados.</p>
      ) : (
        <div className="planning-tabla-wrap">
          <table className="planning-tabla">
            <caption>Objetivos del PDI</caption>
            <thead>
              <tr>
                <th scope="col">Objetivo</th>
                <th scope="col">Fuente</th>
                <th scope="col">Meta</th>
                <th scope="col">Estado de la meta</th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {objetivos.map((o) => (
                <tr key={o.id}>
                  <td>{o.texto}</td>
                  <td>{o.fuente === '' ? 'UNKNOWN (sin fuente)' : o.fuente}</td>
                  <td>{o.meta === '' ? 'Sin meta cargada' : o.meta}</td>
                  <td>{o.meta === '' ? 'UNKNOWN (sin meta)' : 'REGISTRADA (pendiente de medición)'}</td>
                  <td>
                    <button type="button" className="planning-boton" onClick={() => onCambio(objetivos.filter((x) => x.id !== o.id))}>
                      Quitar objetivo {o.texto}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form onSubmit={agregar} className="planning-form">
        <label>
          Objetivo
          <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} />
        </label>
        <label>
          Meta (opcional)
          <input value={meta} onChange={(e) => setMeta(e.target.value)} maxLength={64} />
        </label>
        <label>
          Fuente del objetivo
          <input value={fuente} onChange={(e) => setFuente(e.target.value)} maxLength={120} />
        </label>
        <button type="submit" className="planning-boton">Agregar objetivo</button>
      </form>
    </section>
  )
}

/** Importacion CSV de cohorte: columnas cohorte, estudiante, retenido (SI, NO o vacio = UNKNOWN). */
function ImportarCohorte({ asOf, onAsOf }: { asOf: string; onAsOf: (valor: string) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  const resultado = useMemo(() => (texto === null ? null : parsearCohorteCSV(texto)), [texto])
  const retencion = useMemo(() => (resultado ? calcularRetencion(resultado.filas) : null), [resultado])

  const alCargar = async (archivo: File | undefined) => {
    if (!archivo) return
    setTexto(await archivo.text())
  }

  return (
    <section aria-labelledby="cohorte-titulo" className="planning-seccion">
      <h2 id="cohorte-titulo">Cohorte: importar CSV y retencion</h2>
      <p className="planning-ayuda">
        Columnas: cohorte, estudiante, retenido (SI, NO o vacio). Un valor vacio no cuenta como retenido: queda en estado desconocido.
      </p>
      <label className="planning-archivo">
        Archivo CSV de cohorte
        <input type="file" accept=".csv,text/csv" onChange={(e) => void alCargar(e.target.files?.[0])} />
      </label>
      <label className="planning-form-label">
        Fecha as-of de la medición
        <input type="date" value={asOf} onChange={(e) => onAsOf(e.target.value)} />
      </label>
      <p className="planning-linaje">
        Detección de duplicados en CSV: {resultado?.duplicados ?? 0} filas idénticas descartadas; duplicados conflictivos se reportan como error.
      </p>
      {resultado && resultado.errores.length > 0 && (
        <ul className="planning-errores" role="alert">
          {resultado.errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {retencion && (
        <dl className="planning-metricas">
          <div>
            <dt>Retencion</dt>
            <dd>
              {retencion.porcentaje === null ? 'UNKNOWN (sin datos)' : `${retencion.porcentaje}%`} <span className="planning-estado">{retencion.estado}</span>
            </dd>
          </div>
          <div>
            <dt>Fraccion</dt>
            <dd>{retencion.fraccion}</dd>
          </div>
          <div>
            <dt>Desconocidos</dt>
            <dd>{retencion.desconocidos}</dd>
          </div>
        </dl>
      )}
      <p className="planning-linaje">Linaje: fuente CSV cargado en el navegador; regla: SI / (SI + NO), filas vacias excluidas.</p>
    </section>
  )
}

/** Linaje de cada metrica: fuente, regla, fecha y estado stale visibles. */
function LinajeMetricas({ linajes, asOf }: { linajes: Linaje[]; asOf: string }) {
  const [filtro, setFiltro] = useState('')
  const celdas = filtrarIndicadores({ carrera: filtro }, GRUPOS_DEMO)
  return (
    <section aria-labelledby="linaje-titulo" className="planning-seccion">
      <h2 id="linaje-titulo">Linaje de metricas</h2>
      <div className="planning-tabla-wrap">
        <table className="planning-tabla">
          <caption>Origen y regla de cada metrica</caption>
          <thead>
            <tr>
              <th scope="col">Metrica</th>
              <th scope="col">Fuente</th>
              <th scope="col">Regla</th>
              <th scope="col">Fuente stale</th>
            </tr>
          </thead>
          <tbody>
            {linajes.map((l) => {
              const stale = l.fechaFuente !== undefined && esObsoleto(asOf, l.fechaFuente, l.staleAfterDays ?? STALE_DIAS_DEMO)
              return (
                <tr key={l.metrica}>
                  <td>{l.metrica}</td>
                  <td>{l.fuente}</td>
                  <td>{l.regla}</td>
                  <td>
                    {l.fechaFuente === undefined
                      ? 'sin fecha de fuente'
                      : `${stale ? 'SI' : 'NO'} (fuente ${l.fechaFuente}, as-of ${asOf}, tolerancia ${l.staleAfterDays ?? STALE_DIAS_DEMO} d)`}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <fieldset className="planning-filtros">
        <legend>Filtros de indicadores</legend>
        <label>
          Carrera (grupo sintético)
          <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="">Todas</option>
            {GRUPOS_DEMO.map((g) => (
              <option key={g.etiqueta} value={g.etiqueta}>{g.etiqueta}</option>
            ))}
          </select>
        </label>
        <div className="planning-tabla-wrap">
        <table className="planning-tabla">
          <caption>Indicadores filtrados (n; supresión k&lt;{K_SUPRESION})</caption>
          <thead>
            <tr>
              <th scope="col">Grupo</th>
              <th scope="col">n publicado</th>
              <th scope="col">Motivo</th>
            </tr>
          </thead>
          <tbody>
            {celdas.map((c) => (
              <tr key={c.etiqueta}>
                <td>{c.etiqueta}</td>
                <td>{c.n === null ? 'SUPRIMIDO' : c.n}</td>
                <td>{c.motivo}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </fieldset>
    </section>
  )
}

const LINAJE_BASE: Linaje[] = [
  {
    metrica: 'Retencion de cohorte',
    fuente: 'CSV importado',
    regla: 'SI / (SI + NO); vacios excluidos y marcados',
    fechaFuente: '2026-10-01',
    staleAfterDays: STALE_DIAS_DEMO,
  },
  {
    metrica: 'Tiempo neto',
    fuente: 'Medicion manual o asistida',
    regla: 'real - retrabajo; ahorro = base - neto',
    fechaFuente: '2026-12-01',
    staleAfterDays: STALE_DIAS_DEMO,
  },
]

/** Informe con revision y aprobacion. Export CSV. Errores de sesion se muestran, no se ocultan. */
function InformePlanificacion({ metricas }: { metricas: MetricaInforme[] }) {
  const [informe, setInforme] = useState<Informe | null>(null)
  const [codigo, setCodigo] = useState('')
  const [titulo, setTitulo] = useState('')
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [etag, setEtag] = useState<string | null>(null)
  const [hashCsv, setHashCsv] = useState<string | null>(null)

  const ejecutar = async (accion: () => Promise<{ datos: Informe; etag: string | null }>) => {
    try {
      const respuesta = await accion()
      setInforme(respuesta.datos)
      setEtag(respuesta.etag)
      setMensaje(null)
    } catch (e) {
      setMensaje(e instanceof ErrorPlanning ? e.message : 'No se pudo completar la operacion.')
    }
  }

  const exportar = async () => {
    const csv = informeACSV(metricas)
    setHashCsv(await hashCSV(csv))
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `informe-planificacion-${informe?.code ?? 'borrador'}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section aria-labelledby="informe-titulo" className="planning-seccion">
      <h2 id="informe-titulo">Informe: revision y aprobacion</h2>
      <div className="planning-evidencia">
        <p className="planning-linaje">
          Supresión k&lt;{K_SUPRESION} en exportación: los grupos con n&lt;{K_SUPRESION} se publican como SUPRIMIDO y la supresión complementaria evita deducir el valor oculto.
        </p>
        <p className="planning-linaje">RBAC por rol en la revisión: revisan ADMIN y ANALISTA; el autor no aprueba su propio informe.</p>
        <p className="planning-linaje">Aislamiento por tenant en la revisión: el tenant de la sesión se comprueba antes de leer el informe; ningún parámetro del cliente lo define.</p>
        <p className="planning-linaje">
          Escape XSS verificado: la muestra <code>{MUESTRA_XSS}</code> se muestra como <code>{escaparHtml(MUESTRA_XSS)}</code> (texto, nunca HTML).
        </p>
        <p className="planning-linaje">
          ETag de exportación: {etag ?? 'sin informe creado'}. GET /informes/:id devuelve ETag y la revisión exige If-Match.
        </p>
        <p role="status" className="planning-linaje">
          Hash de exportación: SHA-256 del CSV generado — {hashCsv ?? 'aún sin exportar'}.
        </p>
      </div>
      {mensaje && <p role="alert" className="planning-error">{mensaje}</p>}
      {informe === null ? (
        <form
          className="planning-form"
          onSubmit={(e) => {
            e.preventDefault()
            void ejecutar(() => crearInforme(codigo, titulo))
          }}
        >
          <label>
            Codigo
            <input required value={codigo} onChange={(e) => setCodigo(e.target.value)} maxLength={64} />
          </label>
          <label>
            Titulo
            <input required value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} />
          </label>
          <button type="submit" className="planning-boton">Crear informe</button>
        </form>
      ) : (
        <div className="planning-informe">
          <p>
            <strong>{informe.title}</strong> ({informe.code}) · estado <span className="planning-estado">{informe.estado}</span> · revision {informe.revision}
          </p>
          <div className="planning-acciones">
            <button type="button" className="planning-boton" onClick={() => void ejecutar(() => cambiarEstadoInforme(informe.id, informe.revision, 'IN_REVIEW'))}>
              Enviar a revision
            </button>
            <button type="button" className="planning-boton" onClick={() => void ejecutar(() => aprobarInforme(informe.id, informe.revision, 'Aprobado en revision'))}>
              Aprobar (revisor distinto del autor)
            </button>
          </div>
        </div>
      )}
      <button type="button" className="planning-boton" onClick={() => void exportar()}>
        Exportar informe en CSV
      </button>
    </section>
  )
}

/** Medicion de tiempo neto: minutos base, reales y retrabajo. Calculo local y envio al servidor. */
function TiempoNeto() {
  const [valores, setValores] = useState({ base: '', real: '', retrabajo: '' })
  const [modo, setModo] = useState<'MANUAL' | 'ASSISTED'>('MANUAL')
  const [error, setError] = useState<string | null>(null)
  const [resultado, setResultado] = useState<ReturnType<typeof medirTiempoNeto> | null>(null)

  const calcular = (e: FormEvent) => {
    e.preventDefault()
    try {
      const r = medirTiempoNeto(Number(valores.base), Number(valores.real), Number(valores.retrabajo))
      setResultado(r)
      setError(null)
    } catch (err) {
      setResultado(null)
      setError(err instanceof RangeError ? err.message : 'Valores invalidos.')
    }
  }

  const guardar = async () => {
    if (!resultado) return
    try {
      await registrarMedicion({
        processCode: 'PLANIFICACION-DEMO',
        actorRole: 'AUTHOR',
        mode: modo,
        baselineMinutes: String(valores.base),
        actualMinutes: String(valores.real),
        reworkMinutes: String(valores.retrabajo),
      })
      setError(null)
    } catch (err) {
      setError(err instanceof ErrorPlanning ? err.message : 'No se pudo guardar la medicion.')
    }
  }

  const campo = (id: 'base' | 'real' | 'retrabajo', etiqueta: string) => (
    <label>
      {etiqueta}
      <input
        inputMode="decimal"
        value={valores[id]}
        onChange={(e) => setValores({ ...valores, [id]: e.target.value })}
        required
      />
    </label>
  )

  return (
    <section aria-labelledby="tiempo-titulo" className="planning-seccion">
      <h2 id="tiempo-titulo">Medicion de tiempo neto</h2>
      <p className="planning-linaje">
        Modo asistido de medición: el selector registra MANUAL o ASSISTED en /mediciones con la misma regla neto = real - retrabajo.
      </p>
      <fieldset className="planning-filtros">
        <legend>Modo de medición</legend>
        <label>
          <input type="radio" name="modo-medicion" value="MANUAL" checked={modo === 'MANUAL'} onChange={() => setModo('MANUAL')} />
          Manual
        </label>
        <label>
          <input type="radio" name="modo-medicion" value="ASSISTED" checked={modo === 'ASSISTED'} onChange={() => setModo('ASSISTED')} />
          Asistido
        </label>
      </fieldset>
      <form onSubmit={calcular} className="planning-form">
        {campo('base', 'Minutos linea base')}
        {campo('real', 'Minutos reales')}
        {campo('retrabajo', 'Minutos de retrabajo')}
        <button type="submit" className="planning-boton">Calcular</button>
      </form>
      {error && <p role="alert" className="planning-error">{error}</p>}
      {resultado && (
        <dl className="planning-metricas">
          <div>
            <dt>Tiempo neto</dt>
            <dd>{resultado.neto} min</dd>
          </div>
          <div>
            <dt>Ahorro</dt>
            <dd>
              {resultado.ahorro} min {resultado.ahorroPct === null ? '' : `(${resultado.ahorroPct}%)`}
            </dd>
          </div>
          <button type="button" className="planning-boton" onClick={() => void guardar()}>
            Guardar medicion
          </button>
        </dl>
      )}
      <p className="planning-linaje">Modo seleccionado para el guardado: {modo}.</p>
    </section>
  )
}

export default function PlanningPage() {
  const [objetivos, setObjetivos] = useState<Objetivo[]>([])
  const [asOf, setAsOf] = useState(AS_OF_DEMO)
  // Grupos sintéticos: el export aplica la misma supresión k<5 que el informe y los filtros.
  const metricas: MetricaInforme[] = GRUPOS_DEMO.map((g) => ({
    nombre: `Grupo ${g.etiqueta}`,
    valor: `n=${g.n}`,
    estado: g.n < K_SUPRESION ? 'PARCIAL' : 'OK',
    linaje: LINAJE_BASE[0]!,
    n: g.n,
  }))

  return (
    <PortalShell>
      <PageHeader
        titulo="Planificacion"
        descripcion={`${MARCA_DEMO.nombre}. Datos sintéticos.`}
      />
      <PdiObjetivos objetivos={objetivos} onCambio={setObjetivos} />
      <ImportarCohorte asOf={asOf} onAsOf={setAsOf} />
      <LinajeMetricas linajes={LINAJE_BASE} asOf={asOf} />
      <InformePlanificacion metricas={metricas} />
      <TiempoNeto />
    </PortalShell>
  )
}
