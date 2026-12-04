import { useId, useState } from 'react'
import { etiquetaCosto, etiquetaOrigen, leerInforme, type InformeFabrica } from './factoryModel'

// Panel minimo de la fabrica: carga un informe JSON de `scripts/dev.sh factory report` y lo muestra.
// No hay backend ni ruta propia: el origen (fixture o evidencia real) se muestra siempre.
export default function FactoryPanel() {
  const id = useId()
  const [informe, setInforme] = useState<InformeFabrica | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function cargar(ev: React.ChangeEvent<HTMLInputElement>) {
    const archivo = ev.target.files?.[0]
    if (!archivo) return
    try {
      const resultado = leerInforme(JSON.parse(await archivo.text()))
      if (resultado.ok) {
        setInforme(resultado.informe)
        setError(null)
      } else {
        setInforme(null)
        setError(resultado.error)
      }
    } catch {
      setInforme(null)
      setError('el archivo no es JSON valido')
    }
  }

  return (
    <section aria-labelledby={`${id}-titulo`}>
      <h1 id={`${id}-titulo`}>Fabrica de ingenieria (panel tecnico)</h1>
      <p>
        <label htmlFor={`${id}-archivo`}>Cargar informe JSON del ledger</label>{' '}
        <input id={`${id}-archivo`} type="file" accept="application/json,.json" onChange={cargar} />
      </p>
      {error !== null && (
        <p role="alert">No se pudo cargar: {error}</p>
      )}
      {informe !== null && (
        <div>
          <p role="status">{etiquetaOrigen(informe.source)}</p>
          <dl>
            <dt>Run</dt>
            <dd>{informe.run_id ?? 'sin run'}</dd>
            <dt>Estado</dt>
            <dd>{informe.state ?? 'desconocido'}</dd>
            <dt>Intentos abiertos (OPEN)</dt>
            <dd>{informe.open_attempts.length}</dd>
            <dt>Costo</dt>
            <dd>{etiquetaCosto(informe.metrics.cost)}</dd>
          </dl>
          <table>
            <caption>Metricas del run</caption>
            <thead>
              <tr>
                <th scope="col">Metrica</th>
                <th scope="col">Valor</th>
              </tr>
            </thead>
            <tbody>
              <tr><th scope="row">Intentos totales</th><td>{informe.metrics.attempts_total}</td></tr>
              <tr><th scope="row">Intentos cerrados</th><td>{informe.metrics.attempts_closed}</td></tr>
              <tr><th scope="row">Pico de agentes distintos</th><td>{informe.metrics.peak_distinct_agents}</td></tr>
              <tr><th scope="row">Wall time (s)</th><td>{informe.metrics.wall_seconds}</td></tr>
              <tr><th scope="row">Suma agent-seconds</th><td>{informe.metrics.agent_seconds}</td></tr>
              <tr><th scope="row">Eventos duplicados</th><td>{informe.metrics.duplicate_events}</td></tr>
            </tbody>
          </table>
          {informe.errors.length > 0 && (
            <div role="alert">
              <h2>Errores de validacion</h2>
              <ul>
                {informe.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
