import { useEffect, useMemo, useState } from 'react'
import { apiNotas, ErrorApi } from '../api/alumnoApi'
import {
  ESCALA_DEMO,
  ETIQUETA_CONDICION,
  esAprobada,
  formatearNota,
  type RegistroNota,
} from '../dominio/notas'
import { AvisoEstado } from '../componentes/CamposAccesibles'

type Filtro = 'todas' | 'aprobadas' | 'pendientes'

export default function NotasPage() {
  const [registros, setRegistros] = useState<RegistroNota[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('todas')

  useEffect(() => {
    const controlador = new AbortController()
    apiNotas
      .listar(controlador.signal)
      .then(setRegistros)
      .catch((e: unknown) => {
        if (e instanceof DOMException) return
        setError(e instanceof ErrorApi ? e.message : 'No pudimos cargar tus notas.')
      })
    return () => controlador.abort()
  }, [])

  const visibles = useMemo(() => {
    if (!registros) return []
    if (filtro === 'aprobadas') return registros.filter((r) => r.nota !== null && esAprobada(r.nota))
    if (filtro === 'pendientes') return registros.filter((r) => r.nota === null)
    return registros
  }, [registros, filtro])

  return (
    <main className="alumno-pagina" id="contenido-principal">
      <header className="alumno-encabezado">
        <p className="alumno-encabezado__marca">Campus Abierto Demo</p>
        <h1>Mis notas</h1>
        <p className="alumno-encabezado__ayuda">
          Las notas se muestran con coma decimal y {ESCALA_DEMO.decimales} decimales. Aprobación desde{' '}
          {formatearNota(ESCALA_DEMO.aprobacion, ESCALA_DEMO)}.
        </p>
      </header>

      {error ? <AvisoEstado tipo="alerta">{error}</AvisoEstado> : null}

      <section className="tarjeta" aria-labelledby="titulo-tabla-notas">
        <div className="notas-cabecera">
          <h2 id="titulo-tabla-notas">Calificaciones</h2>
          <div className="filtros" role="group" aria-label="Filtrar calificaciones">
            {(
              [
                ['todas', 'Todas'],
                ['aprobadas', 'Aprobadas'],
                ['pendientes', 'Sin calificar'],
              ] as const
            ).map(([valor, texto]) => (
              <button
                key={valor}
                type="button"
                className={`boton boton--chip ${filtro === valor ? 'boton--activo' : ''}`}
                aria-pressed={filtro === valor}
                onClick={() => setFiltro(valor)}
              >
                {texto}
              </button>
            ))}
          </div>
        </div>

        {registros === null && !error ? <p role="status">Cargando tus notas…</p> : null}
        {registros && registros.length === 0 ? <p>Todavía no hay notas cargadas.</p> : null}
        {registros && registros.length > 0 && visibles.length === 0 ? (
          <p>No hay calificaciones para este filtro.</p>
        ) : null}

        {visibles.length > 0 ? (
          <div className="tabla-scroll" tabIndex={0} role="region" aria-label="Tabla de calificaciones, se desplaza horizontalmente">
            <table className="tabla tabla--notas">
              <caption className="sr-only">Calificaciones por materia y período</caption>
              <thead>
                <tr>
                  <th scope="col">Código</th>
                  <th scope="col">Materia</th>
                  <th scope="col">Período</th>
                  <th scope="col" className="celda-numero">
                    Nota
                  </th>
                  <th scope="col">Condición</th>
                  <th scope="col">Fecha</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((r) => (
                  <tr key={`${r.espacio}-${r.periodo}-${r.codigo}`}>
                    <td>{r.codigo}</td>
                    <th scope="row">{r.nombre}</th>
                    <td>{r.periodo}</td>
                    <td className="celda-numero">
                      {r.nota === null ? (
                        <span className="texto-suave">Sin calificar</span>
                      ) : (
                        <span className="nota">{formatearNota(r.nota)}</span>
                      )}
                    </td>
                    <td>{ETIQUETA_CONDICION[r.condicion]}</td>
                    <td>{new Date(`${r.fecha}T00:00:00`).toLocaleDateString('es-AR')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </main>
  )
}
