import { useEffect, useId, useState } from 'react'
import { etiquetaCosto, etiquetaOrigen, leerInforme, type InformeFabrica } from './factoryModel'

// Panel de la fabrica (solo lectura, rol administrador). Lee GET /api/demo/v1/factory/estado y
// /ledger: el backend sirve lo que scripts/factory dejo en .artifacts/factory; no ejecuta nada.
// El origen (fixture o evidencia real) se muestra siempre.

const BASE_FABRICA = '/api/demo/v1/factory'

interface RespuestaEstado {
  disponible: boolean
  run_id: string | null
  motivo: string | null
  informe: unknown
}

interface RespuestaLedger {
  disponible: boolean
  run_id: string | null
  motivo: string | null
  total: number
  invalidas: number
  eventos: unknown[]
}

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'error'; mensaje: string }
  | {
      tipo: 'lista'
      informe: InformeFabrica | null
      motivo: string | null
      ledgerTotal: number | null
      ledgerInvalidas: number
    }

async function pedirJson<T>(ruta: string): Promise<T> {
  const respuesta = await fetch(`${BASE_FABRICA}${ruta}`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })
  if (!respuesta.ok) {
    // 401 vence la sesion y 403 es rol insuficiente: ninguno se trata como 200 vacio.
    throw new Error(`HTTP ${respuesta.status}`)
  }
  return (await respuesta.json()) as T
}

export default function FactoryPanel() {
  const id = useId()
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' })

  useEffect(() => {
    let vigente = true
    Promise.all([pedirJson<RespuestaEstado>('/estado'), pedirJson<RespuestaLedger>('/ledger?limit=1')])
      .then(([estado, ledger]) => {
        if (!vigente) return
        let informe: InformeFabrica | null = null
        let motivo = estado.motivo
        if (estado.disponible) {
          const resultado = leerInforme(estado.informe)
          if (resultado.ok) {
            informe = resultado.informe
          } else {
            motivo = resultado.error
          }
        }
        setCarga({
          tipo: 'lista',
          informe,
          motivo,
          ledgerTotal: ledger.disponible ? ledger.total : null,
          ledgerInvalidas: ledger.invalidas,
        })
      })
      .catch((error: unknown) => {
        if (!vigente) return
        const mensaje = error instanceof Error ? error.message : 'error desconocido'
        setCarga({ tipo: 'error', mensaje })
      })
    return () => {
      vigente = false
    }
  }, [])

  return (
    <section aria-labelledby={`${id}-titulo`}>
      <h1 id={`${id}-titulo`}>Fabrica de ingenieria (panel tecnico)</h1>
      {carga.tipo === 'cargando' && <p role="status">Cargando evidencia de la fabrica…</p>}
      {carga.tipo === 'error' && (
        <p role="alert">No se pudo cargar la evidencia: {carga.mensaje}</p>
      )}
      {carga.tipo === 'lista' && carga.informe === null && (
        <p role="status">Sin informe disponible{carga.motivo !== null ? `: ${carga.motivo}` : ''}.</p>
      )}
      {carga.tipo === 'lista' && carga.informe !== null && (
        <div>
          <p role="status">{etiquetaOrigen(carga.informe.source)}</p>
          <dl>
            <dt>Run</dt>
            <dd>{carga.informe.run_id ?? 'sin run'}</dd>
            <dt>Estado</dt>
            <dd>{carga.informe.state ?? 'desconocido'}</dd>
            <dt>Intentos abiertos (OPEN)</dt>
            <dd>{carga.informe.open_attempts.length}</dd>
            <dt>Costo</dt>
            <dd>{etiquetaCosto(carga.informe.metrics.cost)}</dd>
            <dt>Eventos en el ledger</dt>
            <dd>
              {carga.ledgerTotal ?? 'sin ledger'}
              {carga.ledgerInvalidas > 0 ? ` (${carga.ledgerInvalidas} lineas invalidas)` : ''}
            </dd>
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
              <tr><th scope="row">Intentos totales</th><td>{carga.informe.metrics.attempts_total}</td></tr>
              <tr><th scope="row">Intentos cerrados</th><td>{carga.informe.metrics.attempts_closed}</td></tr>
              <tr><th scope="row">Pico de agentes distintos</th><td>{carga.informe.metrics.peak_distinct_agents}</td></tr>
              <tr><th scope="row">Wall time (s)</th><td>{carga.informe.metrics.wall_seconds}</td></tr>
              <tr><th scope="row">Suma agent-seconds</th><td>{carga.informe.metrics.agent_seconds}</td></tr>
              <tr><th scope="row">Eventos duplicados</th><td>{carga.informe.metrics.duplicate_events}</td></tr>
            </tbody>
          </table>
          {carga.informe.errors.length > 0 && (
            <div role="alert">
              <h2>Errores de validacion</h2>
              <ul>
                {carga.informe.errors.map((e, indice) => (
                  <li key={`${indice}-${e}`}>{e}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
