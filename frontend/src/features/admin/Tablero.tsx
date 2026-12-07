import { useId, useState, type FormEvent } from 'react'
import { aCsv } from '../docente/csv'
import { mensajeDe, pedir } from '../docente/api'
import { MINIMO_GRUPO, publicarAgregados, type FilaAgregadaRecibida } from './tablero'
import { useCuenta } from '../../ui'
import '../docente/panel.css'

const CAMPOS_EXPORTACION = [
  { clave: 'grupo', titulo: 'Grupo' },
  { clave: 'poblacion', titulo: 'Población' },
  { clave: 'retencion', titulo: 'Retención (%)' },
]

// Lectura del tablero (backend: ROLES_LECTURA = ANALISTA y ADMIN). Sin cuenta o con otro rol no se muestra nada.
const ROLES_TABLERO = ['ANALISTA', 'ADMIN']

export default function Tablero() {
  const id = useId()
  const cuenta = useCuenta()
  const permitido = cuenta !== null && ROLES_TABLERO.includes(cuenta.rol)
  // La institucion la fija la sesion en el backend: no se envia desde el cliente.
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
      const params = new URLSearchParams({ periodo })
      if (carrera.trim()) params.set('carrera', carrera.trim())
      const r = await pedir<{ filas: FilaAgregadaRecibida[] }>(`/tablero/agregados?${params.toString()}`)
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

  if (!permitido) {
    return (
      <section className="panel" aria-labelledby={`${id}-titulo`}>
        <h1 id={`${id}-titulo`}>Acceso no permitido</h1>
        <p>Tu rol{cuenta ? ` (${cuenta.rol})` : ''} no puede ver el tablero de gestión.</p>
      </section>
    )
  }

  return (
    <section className="panel" aria-labelledby={`${id}-titulo`}>
      <h1 id={`${id}-titulo`}>Tablero de gestión</h1>
      <p className="panel-banner">
        Datos sintéticos del demo. Los grupos con menos de {MINIMO_GRUPO} personas se suprimen para proteger la privacidad.
      </p>

      <form className="panel-filtros" onSubmit={consultar} aria-label="Filtros del tablero">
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

      {filas && (filas.length === 0 ? (
        <div className="ui-empty" role="status">
          {carrera.trim()
            ? `No hay agregados para el período ${periodo} y la carrera ${carrera.trim()}. Probá con otro período o quitá el filtro de carrera.`
            : `No hay agregados para el período ${periodo}. Probá con otro período.`}
        </div>
      ) : (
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
      ))}
    </section>
  )
}
