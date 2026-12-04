import { useEffect, useState } from 'react'
import { mensajeDe, pedir, type ComisionDocenteDto } from './api'
import './panel.css'

export default function Oferta() {
  const [comisiones, setComisiones] = useState<ComisionDocenteDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vigente = true
    pedir<{ comisiones: ComisionDocenteDto[] }>('/catalogo/docentes/me/comisiones')
      .then((r) => vigente && setComisiones(r.comisiones))
      .catch((e: unknown) => vigente && setError(mensajeDe(e)))
    return () => {
      vigente = false
    }
  }, [])

  if (error) {
    return (
      <p role="alert" className="panel-error">
        {error}
      </p>
    )
  }
  if (!comisiones) return <p role="status">Cargando comisiones…</p>

  return (
    <section className="panel" aria-labelledby="oferta-titulo">
      <h1 id="oferta-titulo">Mi oferta docente</h1>
      <p className="panel-meta">Comisiones asignadas, cupos y correlativas del período.</p>
      {comisiones.length === 0 ? (
        <p>No tenés comisiones asignadas en este período.</p>
      ) : (
        <div className="panel-tabla-wrap">
          <table className="panel-tabla">
            <caption className="sr-only">Comisiones asignadas al docente</caption>
            <thead>
              <tr>
                <th scope="col">Materia</th>
                <th scope="col">Turno</th>
                <th scope="col">Inscriptos / cupo</th>
                <th scope="col">Correlativas</th>
              </tr>
            </thead>
            <tbody>
              {comisiones.map((c) => (
                <tr key={c.id}>
                  <th scope="row">{c.materia}</th>
                  <td>{c.turno}</td>
                  <td>
                    {c.inscriptos} / {c.cupo}
                  </td>
                  <td>{c.correlativas.length ? c.correlativas.join(', ') : 'Ninguna'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
