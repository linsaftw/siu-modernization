import { useEffect, useId, useState } from 'react'
import { Button } from '../../ui'
import { mensajeDe, pedir, type AsientoContableDto, type OperacionPagoDto } from '../docente/api'
import { conciliar, formatearMonto, type ResultadoConciliacion } from './pagos'
import '../docente/panel.css'

const ETIQUETA_ESTADO: Record<OperacionPagoDto['estado'], string> = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  rechazado: 'Rechazado',
}

export default function Pagos() {
  const id = useId()
  const [operaciones, setOperaciones] = useState<OperacionPagoDto[] | null>(null)
  const [asientos, setAsientos] = useState<AsientoContableDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    setError(null)
    setOperaciones(null)
    setAsientos(null)
    Promise.all([
      pedir<{ operaciones: OperacionPagoDto[] }>('/pagos/sandbox/operaciones'),
      pedir<{ asientos: AsientoContableDto[] }>('/pagos/sandbox/asientos'),
    ])
      .then(([o, a]) => {
        if (!vigente) return
        setOperaciones(o.operaciones)
        setAsientos(a.asientos)
      })
      .catch((e: unknown) => vigente && setError(mensajeDe(e)))
    return () => {
      vigente = false
    }
  }, [intento])

  const reintentar = () => setIntento((n) => n + 1)
  const titulo = 'Pagos y conciliación'

  if (error) {
    return (
      <section className="panel" aria-labelledby={`${id}-titulo`}>
        <h1 id={`${id}-titulo`}>{titulo}</h1>
        <p role="alert" className="panel-error">
          No pudimos cargar las operaciones. {error} Revisá tu conexión e intentá de nuevo.
        </p>
        <p>
          <Button onClick={reintentar}>Reintentar</Button>
        </p>
      </section>
    )
  }
  if (!operaciones || !asientos) {
    return (
      <section className="panel" aria-labelledby={`${id}-titulo`}>
        <h1 id={`${id}-titulo`}>{titulo}</h1>
        <p role="status">Cargando operaciones…</p>
      </section>
    )
  }

  const conc: ResultadoConciliacion = conciliar(operaciones, asientos)
  const sinIncidencias =
    conc.soloEnPasarela.length === 0 &&
    conc.soloEnContabilidad.length === 0 &&
    conc.diferenciasMonto.length === 0 &&
    conc.referenciasDuplicadas.length === 0

  return (
    <section className="panel" aria-labelledby={`${id}-titulo`}>
      <h1 id={`${id}-titulo`}>Pagos y conciliación</h1>
      <p className="panel-banner" role="note">
        Pasarela sandbox con fixture: no hay tarjetas ni cobros reales. Las operaciones se identifican por referencia
        idempotente.
      </p>

      <p className="panel-resumen">
        Conciliadas: {conc.conciliadas.length} · Solo en pasarela: {conc.soloEnPasarela.length} · Solo en contabilidad:{' '}
        {conc.soloEnContabilidad.length} · Diferencias de monto: {conc.diferenciasMonto.length}
      </p>
      <p role="status">{sinIncidencias ? 'Sin incidencias de conciliación.' : 'Hay incidencias para revisar.'}</p>

      <div className="panel-tabla-wrap">
        <table className="panel-tabla">
          <caption>Operaciones de la pasarela sandbox</caption>
          <thead>
            <tr>
              <th scope="col">Referencia</th>
              <th scope="col">Monto</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {operaciones.map((op) => (
              <tr key={op.id}>
                <th scope="row">{op.referencia}</th>
                <td>{formatearMonto(op.montoCentavos, op.moneda)}</td>
                <td>{ETIQUETA_ESTADO[op.estado]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {conc.diferenciasMonto.length > 0 && (
        <>
          <h2>Diferencias de monto</h2>
          <ul>
            {conc.diferenciasMonto.map((d) => (
              <li key={d.referencia}>
                {d.referencia}: pasarela {formatearMonto(d.pasarelaCentavos, 'USD')}, contabilidad{' '}
                {formatearMonto(d.contableCentavos, 'USD')}
              </li>
            ))}
          </ul>
        </>
      )}
      {conc.referenciasDuplicadas.length > 0 && (
        <p role="alert" className="panel-error">
          Referencias duplicadas: {conc.referenciasDuplicadas.join(', ')}
        </p>
      )}
    </section>
  )
}
