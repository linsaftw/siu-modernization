import { useEffect, useMemo, useState } from 'react'
import { apiNotas, ErrorApi } from '../api/alumnoApi'
import { ESCALA_DEMO, ETIQUETA_CONDICION, esAprobada, formatearNota, type RegistroNota } from '../dominio/notas'
import { Button, DataTable, PageHeader, Panel, PortalShell, Status, type ColumnaTabla } from '../../../ui'

type Filtro = 'todas' | 'aprobadas' | 'pendientes'

const OPCIONES_FILTRO: readonly (readonly [Filtro, string])[] = [
  ['todas', 'Todas'],
  ['aprobadas', 'Aprobadas'],
  ['pendientes', 'Sin calificar'],
]

const COLUMNAS: ColumnaTabla<RegistroNota>[] = [
  { clave: 'codigo', etiqueta: 'Código', render: (r) => r.codigo },
  { clave: 'nombre', etiqueta: 'Materia', render: (r) => r.nombre },
  { clave: 'periodo', etiqueta: 'Período', render: (r) => r.periodo },
  {
    clave: 'nota',
    etiqueta: 'Nota',
    render: (r) => (r.nota === null ? <span className="texto-suave">Sin calificar</span> : <span className="nota">{formatearNota(r.nota)}</span>),
  },
  { clave: 'condicion', etiqueta: 'Condición', render: (r) => ETIQUETA_CONDICION[r.condicion] },
  { clave: 'fecha', etiqueta: 'Fecha', render: (r) => new Date(`${r.fecha}T00:00:00`).toLocaleDateString('es-AR') },
]

export default function NotasPage() {
  const [registros, setRegistros] = useState<RegistroNota[] | null>(null)
  // Sin ruta de notas para el alumno el error es esperado: se anuncia como alerta, no como info.
  const [noDisponible, setNoDisponible] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('todas')

  useEffect(() => {
    const controlador = new AbortController()
    apiNotas
      .listar(controlador.signal)
      .then(setRegistros)
      .catch((e: unknown) => {
        if (e instanceof DOMException) return
        setNoDisponible(e instanceof ErrorApi ? e.message : 'No pudimos cargar tus notas.')
      })
    return () => controlador.abort()
  }, [])

  const visibles = useMemo(() => {
    if (!registros) return []
    if (filtro === 'aprobadas') return registros.filter((r) => r.nota !== null && esAprobada(r.nota))
    if (filtro === 'pendientes') return registros.filter((r) => r.nota === null)
    return registros
  }, [registros, filtro])

  const estado = registros === null ? 'cargando' : registros.length === 0 ? 'vacio' : 'listo'

  return (
    <PortalShell>
      <PageHeader
        titulo="Mis notas"
        descripcion={`Las notas se muestran con coma decimal y ${ESCALA_DEMO.decimales} decimales. Aprobación desde ${formatearNota(ESCALA_DEMO.aprobacion, ESCALA_DEMO)}.`}
      />

      <Panel titulo="Calificaciones">
        {noDisponible ? (
          <Status tipo="error">
            No pudimos cargar tus notas. {noDisponible} Volvé a intentar en unos minutos.
          </Status>
        ) : (
          <>
            <div className="ui-row" role="group" aria-label="Filtrar calificaciones">
              {OPCIONES_FILTRO.map(([valor, texto]) => (
                <Button
                  key={valor}
                  variante={filtro === valor ? 'primario' : 'secundario'}
                  aria-pressed={filtro === valor}
                  onClick={() => setFiltro(valor)}
                >
                  {texto}
                </Button>
              ))}
            </div>
            <p role="status" aria-live="polite" className="ui-field__ayuda">
              {estado === 'cargando'
                ? 'Cargando tus notas…'
                : estado === 'vacio'
                  ? 'Todavía no hay notas cargadas.'
                  : `Calificaciones disponibles: ${visibles.length}.`}
            </p>
            {estado === 'listo' && (
              <DataTable
                caption="Calificaciones por materia y período"
                columnas={COLUMNAS}
                filas={visibles}
                claveFila={(r) => `${r.espacio}-${r.periodo}-${r.codigo}`}
                vacio={<p style={{ margin: 0 }}>No hay calificaciones para este filtro.</p>}
              />
            )}
          </>
        )}
      </Panel>
    </PortalShell>
  )
}
