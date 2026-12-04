import { useId, useState, type FormEvent } from 'react'
import { mensajeDe, pedir } from '../docente/api'
import { claveIdempotencia, clavePeriodo, validarSalida, type ResultadoValidacion } from './araucano'
import '../docente/panel.css'

// Columnas provisionales: confirmar contra el formato oficial documentado (ver docs/swarm/ui-docente-admin-requests.md).
export const ARAUCANO_COLUMNAS = ['clave', 'titulo', 'cantidad']

export default function Araucano() {
  const id = useId()
  const [institucion, setInstitucion] = useState('INST-DEMO')
  const [periodo, setPeriodo] = useState('2027-1')
  const [errorPeriodo, setErrorPeriodo] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [validacion, setValidacion] = useState<ResultadoValidacion | null>(null)
  const [descarga, setDescarga] = useState<string | null>(null)

  async function generar(ev: FormEvent) {
    ev.preventDefault()
    const errPeriodo = clavePeriodo(periodo)
    setErrorPeriodo(errPeriodo)
    if (errPeriodo) return
    setCargando(true)
    setError(null)
    setValidacion(null)
    try {
      // La misma clave de idempotencia devuelve el mismo archivo si se repite la exportación.
      const texto = await pedir<string>('/araucano/salidas', {
        metodo: 'POST',
        cuerpo: { institucion, periodo },
        idempotencyKey: claveIdempotencia(institucion, periodo),
        texto: true,
      })
      const v = validarSalida(texto, ARAUCANO_COLUMNAS)
      setValidacion(v)
      if (descarga) URL.revokeObjectURL(descarga)
      setDescarga(v.valido ? URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' })) : null)
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      setCargando(false)
    }
  }

  return (
    <section className="panel" aria-labelledby={`${id}-titulo`}>
      <h1 id={`${id}-titulo`}>Salida Araucano</h1>
      <p className="panel-banner">
        Genera la salida por período con datos sintéticos. No se envía nada a sistemas reales.
      </p>

      <form className="panel-filtros" onSubmit={generar} aria-label="Parámetros de la salida">
        <label>
          Institución
          <input className="panel-input" value={institucion} onChange={(e) => setInstitucion(e.target.value)} required />
        </label>
        <label>
          Período
          <input
            className="panel-input"
            value={periodo}
            onChange={(e) => {
              setPeriodo(e.target.value)
              setErrorPeriodo(null)
            }}
            aria-invalid={errorPeriodo !== null}
            aria-describedby={`${id}-periodo-ayuda`}
            required
          />
        </label>
        <span id={`${id}-periodo-ayuda`} className="panel-meta">
          {errorPeriodo ?? 'Formato AAAA-1, AAAA-2 o AAAA-V'}
        </span>
        <button type="submit" className="panel-boton panel-boton--primario" disabled={cargando}>
          {cargando ? 'Generando…' : 'Generar salida'}
        </button>
      </form>

      <div role="status" aria-live="polite">
        {validacion && (
          <p>
            {validacion.valido
              ? `Salida válida: ${validacion.filas} registros, ${validacion.columnas} columnas.`
              : `La salida tiene ${validacion.errores.length} error(es) y ${validacion.duplicados.length} clave(s) duplicada(s).`}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="panel-error">
          {error}
        </p>
      )}
      {validacion && !validacion.valido && (
        <ul>
          {validacion.errores.map((e, i) => (
            <li key={i}>
              {e.linea > 0 ? `Línea ${e.linea}: ` : ''}
              {e.mensaje}
            </li>
          ))}
          {validacion.duplicados.map((d) => (
            <li key={d}>Clave duplicada: {d}</li>
          ))}
        </ul>
      )}
      {descarga && (
        <div className="panel-acciones">
          <a className="panel-boton" href={descarga} download={`araucano-${periodo}.csv`}>
            Descargar CSV
          </a>
        </div>
      )}
    </section>
  )
}
