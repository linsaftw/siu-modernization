import { useId, useState, type FormEvent } from 'react'
import { aCsv } from '../docente/csv'
import { mensajeDe, pedir, type FilaAgregadaDto } from '../docente/api'
import { MINIMO_GRUPO, publicarAgregados } from './tablero'
import '../docente/panel.css'

const CAMPOS_EXPORTACION = [
  { clave: 'grupo', titulo: 'Grupo' },
  { clave: 'poblacion', titulo: 'Población' },
  { clave: 'retencion', titulo: 'Retención (%)' },
]

export default function Tablero() {
  const id = useId()
  const [institucion, setInstitucion] = useState('INST-DEMO')
  const [periodo, setPeriodo] = useState('2027-1')
  const [carrera, setCarrera] = useState('')
  const [filas, setFilas] = useState<ReturnType<typeof publicarAgregados> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)

  async function consultar(ev: FormEvent) {
    ev.preventDefault()
    setCargando(true)
    setError(null)
    try {
      const params = new URLSearchParams({ institucion, periodo })
      if (carrera.trim()) params.set('carrera', carrera.trim())
      const r = await pedir<{ filas: FilaAgregadaDto[] }>(`/tablero/agregados?${params.toString()}`)
      setFilas(publicarAgregados(r.filas))
    } catch (e) {
      setFilas(null)
      setError(e instanceof RangeError ? e.message : mensajeDe(e))
    } finally {
      setCargando(false)
    }
  }

  function exportar() {
    if (!filas) return
    const contenido = aCsv(
      CAMPOS_EXPORTACION,
      filas.map((f) => ({
        grupo: f.grupo,
        poblacion: f.suprimido ? 'suprimido' : f.poblacion,
        retencion: f.suprimido ? 'suprimido' : f.retencionPct,
      })),
    )
    const url = URL.createObjectURL(new Blob(['﻿' + contenido], { type: 'text/csv;charset=utf-8' }))
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `tablero-${periodo}.csv`
    enlace.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="panel" aria-labelledby={`${id}-titulo`}>
      <h1 id={`${id}-titulo`}>Tablero de gestión</h1>
      <p className="panel-banner">
        Datos sintéticos del demo. Los grupos con menos de {MINIMO_GRUPO} personas se suprimen para proteger la privacidad.
      </p>

      <form className="panel-filtros" onSubmit={consultar} aria-label="Filtros del tablero">
        <label>
          Institución
          <input className="panel-input" value={institucion} onChange={(e) => setInstitucion(e.target.value)} required />
        </label>
        <label>
          Período
          <input
            className="panel-input"
            value={periodo}
            pattern="\d{4}-(1|2|V)"
            onChange={(e) => setPeriodo(e.target.value)}
            required
            aria-describedby={`${id}-periodo-ayuda`}
          />
        </label>
        <span id={`${id}-periodo-ayuda`} className="panel-meta">
          Formato AAAA-1, AAAA-2 o AAAA-V
        </span>
        <label>
          Carrera (opcional)
          <input className="panel-input" value={carrera} onChange={(e) => setCarrera(e.target.value)} />
        </label>
        <button type="submit" className="panel-boton panel-boton--primario" disabled={cargando}>
          {cargando ? 'Consultando…' : 'Consultar'}
        </button>
      </form>

      {error && (
        <p role="alert" className="panel-error">
          {error}
        </p>
      )}

      {filas && (
        <>
          <div className="panel-tabla-wrap">
            <table className="panel-tabla">
              <caption>Retención por grupo, período {periodo}</caption>
              <thead>
                <tr>
                  <th scope="col">Grupo</th>
                  <th scope="col">Población</th>
                  <th scope="col">Retención</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.grupo}>
                    <th scope="row">{f.grupo}</th>
                    <td>{f.suprimido ? `Suprimido (menos de ${MINIMO_GRUPO})` : f.poblacion}</td>
                    <td>{f.suprimido ? 'Suprimido' : `${f.retencionPct} %`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="panel-acciones">
            <button type="button" className="panel-boton" onClick={exportar}>
              Exportar CSV agregado
            </button>
          </div>
        </>
      )}
    </section>
  )
}
