import { useEffect, useState } from 'react'
import { AsyncState, DataTable, PageHeader } from '../../ui'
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

  const estado = error ? 'error' : comisiones === null ? 'cargando' : 'listo'

  return (
    <section className="panel">
      <PageHeader titulo="Mi oferta docente" descripcion="Comisiones asignadas, cupos y correlativas del período." />
      <AsyncState
        estado={estado}
        textoCargando="Cargando comisiones…"
        textoError={error ?? undefined}
        textoVacio="No tenés comisiones asignadas en este período."
      >
        <DataTable
          caption="Comisiones asignadas al docente"
          columnas={[
            { clave: 'materia', etiqueta: 'Materia' },
            { clave: 'turno', etiqueta: 'Turno' },
            {
              clave: 'cupo',
              etiqueta: 'Inscriptos / cupo',
              render: (c) => `${c.inscriptos} / ${c.cupo}`,
            },
            {
              clave: 'correlativas',
              etiqueta: 'Correlativas',
              render: (c) => (c.correlativas.length ? c.correlativas.join(', ') : 'Ninguna'),
            },
          ]}
          filas={comisiones ?? []}
          claveFila={(c) => c.id}
          vacio={<p style={{ margin: 0 }}>No tenés comisiones asignadas en este período.</p>}
        />
      </AsyncState>
    </section>
  )
}
