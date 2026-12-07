import { useEffect, useId, useState } from 'react'
import { AsyncState, Button, type EstadoAsync } from '../../ui'
import {
  esCapacidadNoImplementada,
  obtenerBaseline,
  obtenerCancelacion,
  obtenerControles,
  obtenerDag,
  obtenerDryRun,
  obtenerEstado,
  obtenerLedger,
  obtenerLicencias,
  obtenerPresupuesto,
  obtenerRevision,
  type RespuestaBaseline,
  type RespuestaControles,
  type RespuestaDag,
  type RespuestaLicencias,
  type RespuestaPresupuesto,
  type RespuestaRevision,
} from './api'
import {
  etiquetaBaseline,
  etiquetaControl,
  etiquetaCosto,
  etiquetaDag,
  etiquetaLicencias,
  etiquetaOrigen,
  etiquetaPresupuesto,
  etiquetaPresupuestoReal,
  etiquetaRevision,
  leerInforme,
  SIN_CAPACIDAD,
  type InformeFabrica,
} from './factoryModel'

// Panel de la fabrica (solo lectura, rol administrador). Lee los artefactos que el backend expone
// en GET /api/demo/v1/factory/*. No ejecuta la CLI: cuando el servidor declara 501 se muestra la
// ausencia, nunca un resultado verde fingido. El origen (fixture o evidencia real) se muestra siempre.

const LIMITE_PAGINA = 100

interface Capacidades {
  presupuesto: RespuestaPresupuesto | null
  dag: RespuestaDag | null
  baseline: RespuestaBaseline | null
  revision: RespuestaRevision | null
  licencias: RespuestaLicencias | null
  controles: RespuestaControles | null
  dryRunNoImplementado: boolean
  cancelacionNoImplementado: boolean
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
      capacidades: Capacidades
    }

type Registro<T> = { ok: true; valor: T } | { ok: false; error: unknown }

function registrar<T>(promesa: Promise<T>): Promise<Registro<T>> {
  return promesa.then(
    (valor) => ({ ok: true as const, valor }),
    (error: unknown) => ({ ok: false as const, error }),
  )
}

function valor<T>(registro: Registro<T>): T {
  if (!registro.ok) throw registro.error
  return registro.valor
}

// El estado HTTP se traduce a texto accionable: nunca se muestra el mensaje crudo del fetch
// (puede incluir trazas o datos sensibles) ni un codigo HTTP sin contexto.
function mensajeErrorFabrica(error: unknown): string {
  const conexion = 'No pudimos conectarnos con el servidor de evidencia. Revisá tu conexión e intentá de nuevo.'
  if (error instanceof Error && 'estado' in error && typeof error.estado === 'number') {
    const estado = error.estado
    if (estado === 0) return conexion
    if (estado === 401) return 'Tu sesión venció. Ingresá de nuevo para ver la evidencia de la fábrica.'
    if (estado === 403) return 'Tu rol no tiene permiso para ver la evidencia de la fábrica.'
    if (estado >= 500)
      return 'El servidor no pudo entregar la evidencia de la fábrica. Intentá de nuevo en unos minutos.'
    return 'No se pudo cargar la evidencia de la fábrica. Intentá de nuevo.'
  }
  return conexion
}

export default function FactoryPanel() {
  const id = useId()
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    setCarga({ tipo: 'cargando' })
    Promise.all([
      registrar(obtenerEstado()),
      registrar(obtenerLedger({ limit: 1 })),
      registrar(obtenerPresupuesto()),
      registrar(obtenerDag({ limit: LIMITE_PAGINA })),
      registrar(obtenerDryRun()),
      registrar(obtenerBaseline()),
      registrar(obtenerCancelacion()),
      registrar(obtenerRevision({ limit: LIMITE_PAGINA })),
      registrar(obtenerLicencias({ limit: LIMITE_PAGINA })),
      registrar(obtenerControles()),
    ])
      .then(([estado, ledger, presupuesto, dag, seco, baseline, cancelacion, revision, licencias, controles]) => {
        if (!vigente) return
        // Un 501 es una ausencia declarada: se refleja en la matriz, no aborta el panel.
        // Cualquier otro fallo mantiene el manejo seguro de errores HTTP y de red.
        for (const resultado of [
          estado, ledger, presupuesto, dag, baseline, revision, licencias, controles,
        ]) {
          if (!resultado.ok) {
            setCarga({ tipo: 'error', mensaje: mensajeErrorFabrica(resultado.error) })
            return
          }
        }

        const estadoReal = valor(estado)
        let informe: InformeFabrica | null = null
        let motivo = estadoReal.motivo ?? null
        if (estadoReal.disponible) {
          const resultado = leerInforme(estadoReal.informe)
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
          ledgerTotal: valor(ledger).disponible ? valor(ledger).total : null,
          ledgerInvalidas: valor(ledger).invalidas,
          capacidades: {
            presupuesto: valor(presupuesto),
            dag: valor(dag),
            baseline: valor(baseline),
            revision: valor(revision),
            licencias: valor(licencias),
            controles: valor(controles),
            dryRunNoImplementado: !seco.ok && esCapacidadNoImplementada(seco.error),
            cancelacionNoImplementado: !cancelacion.ok && esCapacidadNoImplementada(cancelacion.error),
          },
        })
      })
      .catch((error: unknown) => {
        if (!vigente) return
        setCarga({ tipo: 'error', mensaje: mensajeErrorFabrica(error) })
      })
    return () => {
      vigente = false
    }
  }, [intento])

  const estado: EstadoAsync = carga.tipo === 'error' ? 'error' : carga.tipo === 'cargando' ? 'cargando' : 'listo'
  const capacidades = carga.tipo === 'lista' ? carga.capacidades : null
  const presupuestoReal = capacidades?.presupuesto?.disponible
    ? etiquetaPresupuestoReal(capacidades.presupuesto.presupuesto)
    : null
  const presupuestoInforme = carga.tipo === 'lista' && carga.informe !== null
    && carga.informe.metrics.budget.limit !== null
    ? etiquetaPresupuesto(carga.informe.metrics)
    : null
  const textoPresupuesto = presupuestoReal ?? presupuestoInforme
  const controles = capacidades?.controles?.disponible ? capacidades.controles.controles : []

  return (
    <section aria-labelledby={`${id}-titulo`}>
      <h1 id={`${id}-titulo`}>Fabrica de ingenieria (panel tecnico)</h1>
      <AsyncState
        estado={estado}
        textoCargando="Cargando evidencia de la fabrica…"
        textoVacio="Sin informe disponible."
        textoError={carga.tipo === 'error' ? carga.mensaje : undefined}
        accionError={<Button autoFocus onClick={() => setIntento((n) => n + 1)}>Reintentar</Button>}
      >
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
      </AsyncState>
      {carga.tipo === 'lista' && capacidades !== null && (
        <section aria-labelledby={`${id}-capacidades`}>
          <h2 id={`${id}-capacidades`}>Capacidades D01-D05</h2>
          <p role="status">
            Los datos se leen de los artefactos expuestos por la API; lo que no expone se marca como no disponible,
            nunca como disponible.
          </p>
          <table>
            <caption>Evidencia por capacidad</caption>
            <thead>
              <tr>
                <th scope="col">Requisito</th>
                <th scope="col">Estado verificable</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">D01</th>
                <td>
                  <strong>DAG de ejecución</strong>: {capacidades.dag ? etiquetaDag(capacidades.dag) : SIN_CAPACIDAD}
                  <br />
                  <strong>Dry-run</strong>: {capacidades.dryRunNoImplementado
                    ? `${SIN_CAPACIDAD} (la API sólo lee artefactos y no ejecuta la CLI).`
                    : 'sin resultado verificable en la API de sólo lectura.'}
                </td>
              </tr>
              <tr>
                <th scope="row">D02</th>
                <td>
                  <strong>Baseline rojo/verde con evidencia</strong>: {capacidades.baseline
                    ? etiquetaBaseline(capacidades.baseline) : SIN_CAPACIDAD}
                </td>
              </tr>
              <tr>
                <th scope="row">D03</th>
                <td>
                  {textoPresupuesto !== null
                    ? `Control de presupuesto: ${textoPresupuesto}. `
                    : 'Presupuesto sin límite registrado en el informe. '}
                  <strong>Cancelación de ejecución</strong>: {capacidades.cancelacionNoImplementado
                    ? `${SIN_CAPACIDAD} (no hay leases persistidos ni permisos por tarea).`
                    : 'sin acción verificable en la API de sólo lectura.'}
                </td>
              </tr>
              <tr>
                <th scope="row">D04</th>
                <td>
                  <ul>
                    <li>{etiquetaControl(controles.find((c) => c.id === 'secretos'), 'Gestión de secretos')}</li>
                    <li>{etiquetaControl(controles.find((c) => c.id === 'inyeccion'), 'Protección contra inyección')}</li>
                    <li>{etiquetaControl(controles.find((c) => c.id === 'sandbox'), 'Aislamiento sandbox')}</li>
                  </ul>
                </td>
              </tr>
              <tr>
                <th scope="row">D05</th>
                <td>
                  <strong>Revisión con SHA</strong>: {capacidades.revision
                    ? etiquetaRevision(capacidades.revision) : SIN_CAPACIDAD}
                  <br />
                  <strong>SBOM</strong>: {capacidades.licencias
                    ? etiquetaLicencias(capacidades.licencias) : SIN_CAPACIDAD}
                  <br />
                  <strong>Licencias del artefacto</strong>: {capacidades.licencias?.disponible
                    && capacidades.licencias.filas.length > 0
                    ? (
                      <ul>
                        {capacidades.licencias.filas.slice(0, 5).map((fila, indice) => (
                          <li key={`${fila.proyecto}-${indice}`}>
                            {fila.proyecto}: {fila.licencia} ({fila.componentes})
                          </li>
                        ))}
                      </ul>
                    )
                    : SIN_CAPACIDAD}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      )}
    </section>
  )
}
