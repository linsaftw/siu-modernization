import { useId, useMemo, useState } from 'react'
import { simular, type ComisionSimulada, type Escenario } from './simulador'
import '../docente/panel.css'
import './Simulador.css'

type ComisionEditable = Record<keyof Omit<ComisionSimulada, 'id'>, string> & { id: string }

const INICIAL: ComisionEditable[] = [
  { id: 'c1', materia: 'Álgebra I', horasSemana: '4', cupo: '40', alumnosMinimo: '10', alumnosMaximo: '32' },
  { id: 'c2', materia: 'Física I', horasSemana: '6', cupo: '30', alumnosMinimo: '8', alumnosMaximo: '28' },
]

function numero(s: string): number {
  return Number(s.replace(',', '.'))
}

export default function Simulador() {
  const id = useId()
  const [comisiones, setComisiones] = useState<ComisionEditable[]>(INICIAL)
  const [horasContratadas, setHorasContratadas] = useState('10')
  const [horasNoDocentes, setHorasNoDocentes] = useState('2')
  const [horasReportadas, setHorasReportadas] = useState('8')

  const resultado = useMemo(() => {
    const escenario: Escenario = {
      comisiones: comisiones.map((c) => ({
        id: c.id,
        materia: c.materia,
        horasSemana: numero(c.horasSemana),
        cupo: numero(c.cupo),
        alumnosMinimo: numero(c.alumnosMinimo),
        alumnosMaximo: numero(c.alumnosMaximo),
      })),
      horasContratadas: numero(horasContratadas),
      horasNoDocentes: numero(horasNoDocentes),
      horasActividadReportada: numero(horasReportadas),
    }
    try {
      return { ok: true as const, datos: simular(escenario) }
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : 'Escenario inválido.' }
    }
  }, [comisiones, horasContratadas, horasNoDocentes, horasReportadas])

  function editar(indice: number, campo: keyof ComisionEditable, valor: string) {
    setComisiones((prev) => prev.map((c, i) => (i === indice ? { ...c, [campo]: valor } : c)))
  }

  const campos: Array<{ clave: keyof ComisionEditable; titulo: string }> = [
    { clave: 'materia', titulo: 'Materia' },
    { clave: 'horasSemana', titulo: 'Horas por semana' },
    { clave: 'cupo', titulo: 'Cupo' },
    { clave: 'alumnosMinimo', titulo: 'Alumnos (mín.)' },
    { clave: 'alumnosMaximo', titulo: 'Alumnos (máx.)' },
  ]

  return (
    <section className="panel" aria-labelledby={`${id}-titulo`}>
      <h1 id={`${id}-titulo`}>Simulador de oferta</h1>
      <p className="panel-banner">
        Escenario ficticio. El resultado muestra brechas e incertidumbre; no define contrataciones ni decisiones laborales.
      </p>

      <fieldset className="simulador-fieldset">
        <legend>Comisiones del escenario</legend>
        <div
          className="panel-tabla-wrap simulador-scroll"
          role="region"
          aria-labelledby={`${id}-tabla`}
          tabIndex={0}
        >
          <table className="panel-tabla">
            <caption className="sr-only" id={`${id}-tabla`}>
              Comisiones editables del escenario
            </caption>
            <thead>
              <tr>
                {campos.map((c) => (
                  <th scope="col" key={c.clave}>
                    {c.titulo}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comisiones.map((c, i) => (
                <tr key={c.id}>
                  {campos.map((campo) => (
                    <td key={campo.clave}>
                      <label className="sr-only" htmlFor={`${id}-${c.id}-${campo.clave}`}>
                        {campo.titulo} de la comisión {i + 1}
                      </label>
                      <input
                        id={`${id}-${c.id}-${campo.clave}`}
                        className="panel-input"
                        inputMode={campo.clave === 'materia' ? 'text' : 'decimal'}
                        value={c[campo.clave]}
                        onChange={(ev) => editar(i, campo.clave, ev.target.value)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </fieldset>

      <div className="panel-filtros">
        <label>
          Horas contratadas
          <input className="panel-input" inputMode="decimal" value={horasContratadas} onChange={(e) => setHorasContratadas(e.target.value)} />
        </label>
        <label>
          Horas no docentes
          <input className="panel-input" inputMode="decimal" value={horasNoDocentes} onChange={(e) => setHorasNoDocentes(e.target.value)} />
        </label>
        <label>
          Actividad reportada
          <input className="panel-input" inputMode="decimal" value={horasReportadas} onChange={(e) => setHorasReportadas(e.target.value)} />
        </label>
      </div>

      {resultado.ok ? null : (
        <p role="alert" className="panel-error">
          No se pudo simular el escenario. {resultado.error} Revisá los valores ingresados y volvé a probar.
        </p>
      )}
      <p role="status" aria-live="polite" className="ui-field__ayuda">
        {resultado.ok ? 'Escenario válido: el resultado se actualizó.' : ''}
      </p>

      {resultado.ok && (
        <section aria-labelledby={`${id}-resultado`}>
          <h2 id={`${id}-resultado`}>Resultado</h2>
          <dl className="panel-resumen">
            <dt>Horas frente a alumnos</dt>
            <dd>{resultado.datos.horasFrenteAlumnos}</dd>
            <dt>Horas requeridas (incluye no docentes)</dt>
            <dd>{resultado.datos.horasRequeridas}</dd>
            <dt>Horas contratadas</dt>
            <dd>{resultado.datos.horasContratadas}</dd>
            <dt>Actividad reportada</dt>
            <dd>{resultado.datos.horasActividadReportada}</dd>
            <dt>Cobertura con horas contratadas</dt>
            <dd>{resultado.datos.coberturaContratadaPct}</dd>
            <dt>Cobertura con actividad reportada</dt>
            <dd>{resultado.datos.coberturaReportadaPct}</dd>
            <dt>Horas por alumno (rango)</dt>
            <dd>
              {resultado.datos.horasPorAlumno.minimo} a {resultado.datos.horasPorAlumno.maximo}
            </dd>
          </dl>
          {resultado.datos.advertencias.length > 0 && (
            <ul>
              {resultado.datos.advertencias.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
          <p className="panel-meta">Costos no calculados: el demo no tiene tarifas cargadas.</p>
        </section>
      )}
    </section>
  )
}
