import { useEffect, useState } from 'react'
import { AsyncState, Button, DataTable, PageHeader } from '../../ui'
import { mensajeDe, pedir, type ComisionDocenteDto } from './api'
import './panel.css'

export default function Oferta() {
  const [comisiones, setComisiones] = useState<ComisionDocenteDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    setError(null)
    setComisiones(null)
    pedir<{ comisiones: ComisionDocenteDto[] }>('/catalogo/docentes/me/comisiones')
      .then((r) => vigente && setComisiones(r.comisiones))
      .catch((e: unknown) => vigente && setError(mensajeDe(e)))
    return () => {
      vigente = false
    }
  }, [intento])

  const estado = error ? 'error' : comisiones === null ? 'cargando' : 'listo'

  return (
    <section className="panel">
      <PageHeader titulo="Mi oferta docente" descripcion="Comisiones asignadas, cupos y correlativas del período." />
      <AsyncState
        estado={estado}
        textoCargando="Cargando comisiones…"
        textoError={`No pudimos cargar tus comisiones. ${error ?? 'Revisá tu conexión e intentá de nuevo.'}`}
        accionError={<Button onClick={() => setIntento((n) => n + 1)}>Reintentar</Button>}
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
