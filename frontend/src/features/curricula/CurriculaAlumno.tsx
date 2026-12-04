import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { mensajeDe } from '../docente/api'
import '../docente/panel.css'
import './curricula.css'
import {
  agruparPorAnio,
  etiquetaCuatrimestre,
  evaluarCursada,
  listarCarreras,
  listarCorrelativas,
  listarMaterias,
  listarPlanes,
  marcarProgreso,
  nombresPorId,
  planPreferido,
  requisitosDe,
  type CarreraDto,
  type CorrelatividadDto,
  type EvaluacionCursadaDto,
  type MateriaDto,
  type PlanDto,
} from './curricula'

type Plan = {
  plan: PlanDto
  materias: MateriaDto[]
  correlativas: CorrelatividadDto[]
}

type Progreso = { regulares: ReadonlySet<number>; aprobadas: ReadonlySet<number> }

const SIN_PROGRESO: Progreso = { regulares: new Set(), aprobadas: new Set() }

export default function CurriculaAlumno() {
  const id = useId()
  const [carreras, setCarreras] = useState<CarreraDto[] | null>(null)
  const [carreraId, setCarreraId] = useState<number | null>(null)
  const [planes, setPlanes] = useState<PlanDto[]>([])
  const [plan, setPlan] = useState<Plan | null>(null)
  const [cargandoPlan, setCargandoPlan] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progreso, setProgreso] = useState<Progreso>(SIN_PROGRESO)
  const [materiaEvaluada, setMateriaEvaluada] = useState<number | null>(null)
  const [evaluacion, setEvaluacion] = useState<EvaluacionCursadaDto | null>(null)
  const [evaluando, setEvaluando] = useState(false)
  // Solo la última selección de carrera/plan gana: las respuestas tardías se descartan.
  const ultimaSeleccion = useRef(0)

  // Carga inicial de carreras (única sincronización con el servidor en efecto; sin setState síncrono).
  useEffect(() => {
    let vigente = true
    listarCarreras()
      .then((lista) => {
        if (vigente) setCarreras(lista)
      })
      .catch((e: unknown) => {
        if (vigente) setError(mensajeDe(e))
      })
    return () => {
      vigente = false
    }
  }, [])

  async function elegirCarrera(valor: string) {
    const token = ++ultimaSeleccion.current
    const idCarrera = valor ? Number(valor) : null
    setCarreraId(idCarrera)
    setPlanes([])
    setPlan(null)
    setEvaluacion(null)
    setMateriaEvaluada(null)
    setProgreso(SIN_PROGRESO)
    setError(null)
    if (idCarrera === null) return
    setCargandoPlan(true)
    try {
      const lista = await listarPlanes(idCarrera)
      if (token !== ultimaSeleccion.current) return
      setPlanes(lista)
      const elegido = planPreferido(lista)
      if (elegido) await cargarPlan(elegido, token)
    } catch (e) {
      if (token === ultimaSeleccion.current) setError(mensajeDe(e))
    } finally {
      if (token === ultimaSeleccion.current) setCargandoPlan(false)
    }
  }

  async function cargarPlan(elegido: PlanDto, token: number) {
    const [materias, correlativas] = await Promise.all([listarMaterias(elegido.id), listarCorrelativas(elegido.id)])
    if (token !== ultimaSeleccion.current) return
    setPlan({ plan: elegido, materias, correlativas })
  }

  async function elegirPlan(valor: string) {
    const token = ++ultimaSeleccion.current
    const elegido = planes.find((p) => p.id === Number(valor))
    if (!elegido) return
    setPlan(null)
    setEvaluacion(null)
    setMateriaEvaluada(null)
    setProgreso(SIN_PROGRESO)
    setError(null)
    setCargandoPlan(true)
    try {
      await cargarPlan(elegido, token)
    } catch (e) {
      if (token === ultimaSeleccion.current) setError(mensajeDe(e))
    } finally {
      if (token === ultimaSeleccion.current) setCargandoPlan(false)
    }
  }

  const grupos = useMemo(() => (plan ? agruparPorAnio(plan.materias) : []), [plan])
  const nombres = useMemo(() => (plan ? nombresPorId(plan.materias) : new Map<number, string>()), [plan])
  const materiaActual = useMemo(
    () => plan?.materias.find((m) => m.id === materiaEvaluada) ?? null,
    [plan, materiaEvaluada],
  )

  function cambiarProgreso(materiaId: number, tipo: 'regular' | 'aprobada', activo: boolean) {
    setProgreso((previo) => marcarProgreso(previo, materiaId, tipo, activo))
    setEvaluacion(null)
  }

  async function evaluar(ev: FormEvent) {
    ev.preventDefault()
    if (!plan || materiaEvaluada === null) return
    setEvaluando(true)
    setError(null)
    try {
      const resultado = await evaluarCursada(
        plan.plan.id,
        materiaEvaluada,
        [...progreso.regulares],
        [...progreso.aprobadas],
      )
      setEvaluacion(resultado)
    } catch (e) {
      setEvaluacion(null)
      setError(mensajeDe(e))
    } finally {
      setEvaluando(false)
    }
  }

  return (
    <section className="panel curricula" aria-labelledby={`${id}-titulo`}>
      <h1 id={`${id}-titulo`}>Plan de estudios y correlativas</h1>
      <p className="panel-banner">
        Datos sintéticos del demo. Marcá las materias que ya regularizaste o aprobaste y consultá si podés cursar otra.
      </p>

      {error ? (
        <p role="alert" className="panel-error">
          {error}
        </p>
      ) : null}

      {carreras === null && !error ? <p role="status">Cargando carreras…</p> : null}

      {carreras ? (
        <div className="panel-filtros">
          <label>
            Carrera
            <select
              className="panel-input"
              value={carreraId ?? ''}
              onChange={(e) => void elegirCarrera(e.target.value)}
            >
              <option value="">Elegí una carrera</option>
              {carreras.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>
          {planes.length > 0 ? (
            <label>
              Plan
              <select
                className="panel-input"
                value={plan?.plan.id ?? ''}
                onChange={(e) => void elegirPlan(e.target.value)}
              >
                {planes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.codigo} ({p.estado.toLowerCase()})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      ) : null}

      {cargandoPlan ? <p role="status">Cargando plan…</p> : null}

      {plan && grupos.length === 0 ? <p>Este plan todavía no tiene materias cargadas.</p> : null}

      {plan && grupos.length > 0 ? (
        <>
          <p className="panel-meta">
            Plan {plan.plan.codigo}: {plan.plan.cargaHorariaTotal} horas totales. {plan.materias.length} materias.
          </p>
          {grupos.map((grupo) => (
            <section key={grupo.anio} className="curricula-anio" aria-labelledby={`${id}-anio-${grupo.anio}`}>
              <h2 id={`${id}-anio-${grupo.anio}`}>Año {grupo.anio}</h2>
              <div className="panel-tabla-wrap" tabIndex={0} role="region" aria-labelledby={`${id}-anio-${grupo.anio}`}>
                <table className="panel-tabla">
                  <caption className="sr-only">Materias del año {grupo.anio}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Código</th>
                      <th scope="col">Materia</th>
                      <th scope="col">Cuatrimestre</th>
                      <th scope="col">Tipo</th>
                      <th scope="col">Correlativas</th>
                      <th scope="col">Ya regularizada</th>
                      <th scope="col">Ya aprobada</th>
                      <th scope="col">Consultar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grupo.materias.map((m) => {
                      const req = requisitosDe(m.id, plan.correlativas)
                      const regular = progreso.regulares.has(m.id)
                      const aprobada = progreso.aprobadas.has(m.id)
                      return (
                        <tr key={m.id}>
                          <td>{m.codigo}</td>
                          <td>{m.nombre}</td>
                          <td>{etiquetaCuatrimestre(m.cuatrimestre)}</td>
                          <td>{m.tipo === 'OBLIGATORIA' ? 'Obligatoria' : 'Optativa'}</td>
                          <td>
                            {req.regulares.length + req.aprobadas.length === 0 ? (
                              'Sin correlativas'
                            ) : (
                              <ul className="curricula-requisitos">
                                {req.regulares.map((r) => (
                                  <li key={`r-${r}`}>Regular: {nombres.get(r) ?? r}</li>
                                ))}
                                {req.aprobadas.map((r) => (
                                  <li key={`a-${r}`}>Aprobada: {nombres.get(r) ?? r}</li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`${m.codigo} regularizada`}
                              checked={regular}
                              onChange={(e) => cambiarProgreso(m.id, 'regular', e.target.checked)}
                            />
                          </td>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`${m.codigo} aprobada`}
                              checked={aprobada}
                              onChange={(e) => cambiarProgreso(m.id, 'aprobada', e.target.checked)}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="panel-boton"
                              aria-pressed={materiaEvaluada === m.id}
                              onClick={() => {
                                setMateriaEvaluada(m.id)
                                setEvaluacion(null)
                              }}
                            >
                              Consultar
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}

          <section className="curricula-evaluacion" aria-labelledby={`${id}-evaluacion`}>
            <h2 id={`${id}-evaluacion`}>¿Puedo cursar?</h2>
            {materiaActual ? (
              <form onSubmit={evaluar}>
                <p>
                  Materia elegida: <strong>{materiaActual.codigo} {materiaActual.nombre}</strong>
                </p>
                <button type="submit" className="panel-boton" disabled={evaluando}>
                  {evaluando ? 'Consultando…' : 'Consultar correlativas'}
                </button>
              </form>
            ) : (
              <p>Elegí una materia con el botón Consultar para verificar tus correlativas.</p>
            )}
            {evaluacion ? (
              evaluacion.puedeCursar ? (
                <p role="status" className="curricula-ok">
                  Podés cursar esta materia con tu progreso actual.
                </p>
              ) : (
                <div role="status" className="curricula-faltantes">
                  <p>Todavía no podés cursar esta materia. Te falta:</p>
                  <ul>
                    {evaluacion.faltantes.map((f) => (
                      <li key={`${f.requiereMateriaId}-${f.motivo}`}>
                        {f.codigo} {f.nombre}: {f.motivo}
                      </li>
                    ))}
                  </ul>
                </div>
              )
            ) : null}
          </section>
        </>
      ) : null}
    </section>
  )
}
