import { useId } from 'react'

export interface FilaRecibo {
  etiqueta: string
  valor: string
}

export interface ReceiptProps {
  titulo: string
  filas: FilaRecibo[]
  // Codigo de referencia (por ejemplo, id de operacion sintetico). Se muestra en texto plano.
  codigo?: string
}

// Resumen de una operacion (inscripcion, pago, comprobante). Lista de definicion, sin tabla.
export function Receipt({ titulo, filas, codigo }: ReceiptProps) {
  const id = useId()
  return (
    <section className="ui-card" aria-labelledby={id}>
      <h2 id={id} className="ui-panel__title">
        {titulo}
      </h2>
      <dl className="ui-receipt">
        {filas.map((fila) => (
          <div key={fila.etiqueta} style={{ display: 'contents' }}>
            <dt className="ui-receipt__term">{fila.etiqueta}</dt>
            <dd className="ui-receipt__value">{fila.valor}</dd>
          </div>
        ))}
      </dl>
      {codigo ? <p className="ui-receipt__code">Referencia: {codigo}</p> : null}
    </section>
  )
}
