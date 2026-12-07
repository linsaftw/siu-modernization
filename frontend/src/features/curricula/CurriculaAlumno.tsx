import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { mensajeDe } from '../docente/api'
import '../docente/panel.css'
import './curricula.css'
import { AsyncState, Button, DataTable, FormField, PageHeader, Status } from '../../ui'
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

  const estadoCarreras = carreras === null && !error ? 'cargando' : carreras?.length === 0 ? 'vacio' : 'listo'

  return (
    <section className="panel curricula" aria-labelledby={`${id}-titulo`}>
      <PageHeader
        titulo="Plan de estudios y correlativas"
        descripcion="Datos sintéticos del demo. Marcá las materias que ya regularizaste o aprobaste y consultá si podés cursar otra."
      />

      {error ? <Status tipo="error">{error}</Status> : null}

      <AsyncState
        estado={estadoCarreras}
        textoCargando="Cargando carreras…"
        textoVacio="No hay carreras disponibles para consultar el plan de estudios. Consultá con la institución."
      >
        {carreras ? (
          <div className="panel-filtros">
            <FormField etiqueta="Carrera">
              {(control) => (
                <select
                  {...control}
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
              )}
            </FormField>
            {planes.length > 0 ? (
              <FormField etiqueta="Plan">
                {(control) => (
                  <select
                    {...control}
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
                )}
              </FormField>
            ) : null}
          </div>
        ) : null}
      </AsyncState>

      <AsyncState
        estado={cargandoPlan ? 'cargando' : error || plan ? 'listo' : 'vacio'}
        textoCargando="Cargando plan…"
        textoVacio="Elegí una carrera con planes disponibles para ver sus materias y sus correlativas."
      >
        {plan && grupos.length === 0 ? <p>Este plan todavía no tiene materias cargadas.</p> : null}

        {plan && grupos.length > 0 ? (
          <>
            <p className="panel-meta">
              Plan {plan.plan.codigo}: {plan.plan.cargaHorariaTotal} horas totales. {plan.materias.length} materias.
            </p>
            {grupos.map((grupo) => (
              <section key={grupo.anio} className="curricula-anio" aria-labelledby={`${id}-anio-${grupo.anio}`}>
                <h2 id={`${id}-anio-${grupo.anio}`}>Año {grupo.anio}</h2>
                <DataTable
                  caption={`Materias del año ${grupo.anio}`}
                  columnas={[
                    { clave: 'codigo', etiqueta: 'Código', render: (m) => m.codigo },
                    { clave: 'materia', etiqueta: 'Materia', render: (m) => m.nombre },
                    { clave: 'cuatrimestre', etiqueta: 'Cuatrimestre', render: (m) => etiquetaCuatrimestre(m.cuatrimestre) },
                    {
                      clave: 'tipo',
                      etiqueta: 'Tipo',
                      render: (m) => (m.tipo === 'OBLIGATORIA' ? 'Obligatoria' : 'Optativa'),
                    },
                    {
                      clave: 'correlativas',
                      etiqueta: 'Correlativas',
                      render: (m) => {
                        const req = requisitosDe(m.id, plan.correlativas)
                        if (req.regulares.length + req.aprobadas.length === 0) return 'Sin correlativas'
                        return (
                          <ul className="curricula-requisitos">
                            {req.regulares.map((r) => (
                              <li key={`r-${r}`}>Regular: {nombres.get(r) ?? r}</li>
                            ))}
                            {req.aprobadas.map((r) => (
                              <li key={`a-${r}`}>Aprobada: {nombres.get(r) ?? r}</li>
                            ))}
                          </ul>
                        )
                      },
                    },
                    {
                      clave: 'regularizada',
                      etiqueta: 'Ya regularizada',
                      render: (m) => (
                        <input
                          type="checkbox"
                          aria-label={`${m.codigo} regularizada`}
                          checked={progreso.regulares.has(m.id)}
                          onChange={(e) => cambiarProgreso(m.id, 'regular', e.target.checked)}
                        />
                      ),
                    },
                    {
                      clave: 'aprobada',
                      etiqueta: 'Ya aprobada',
                      render: (m) => (
                        <input
                          type="checkbox"
                          aria-label={`${m.codigo} aprobada`}
                          checked={progreso.aprobadas.has(m.id)}
                          onChange={(e) => cambiarProgreso(m.id, 'aprobada', e.target.checked)}
                        />
                      ),
                    },
                    {
                      clave: 'consultar',
                      etiqueta: 'Consultar',
                      render: (m) => (
                        <Button
                          variante="secundario"
                          aria-pressed={materiaEvaluada === m.id}
                          onClick={() => {
                            setMateriaEvaluada(m.id)
                            setEvaluacion(null)
                          }}
                        >
                          Consultar
                        </Button>
                      ),
                    },
                  ]}
                  filas={grupo.materias}
                  claveFila={(m) => String(m.id)}
                  vacio="Sin materias en este año."
                />
              </section>
            ))}

            <section className="curricula-evaluacion" aria-labelledby={`${id}-evaluacion`}>
              <h2 id={`${id}-evaluacion`}>¿Puedo cursar?</h2>
              {materiaActual ? (
                <form onSubmit={evaluar}>
                  <p>
                    Materia elegida: <strong>{materiaActual.codigo} {materiaActual.nombre}</strong>
                  </p>
                  <Button type="submit" disabled={evaluando}>
                    {evaluando ? 'Consultando…' : 'Consultar correlativas'}
                  </Button>
                </form>
              ) : (
                <p>Elegí una materia con el botón Consultar para verificar tus correlativas.</p>
              )}
              {evaluacion ? (
                evaluacion.puedeCursar ? (
                  <Status tipo="exito">Podés cursar esta materia con tu progreso actual.</Status>
                ) : (
                  <div className="curricula-faltantes">
                    <Status tipo="alerta">Todavía no podés cursar esta materia. Te falta:</Status>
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
      </AsyncState>
    </section>
  )
}
