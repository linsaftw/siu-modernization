import { useEffect, useId, useState } from 'react'
import { Button, Dialog, PageHeader, Status } from '../../ui'
import { mensajeDe, pedir, type ActaDto } from './api'
import { aCsv } from './csv'
import {
  estaAprobado,
  formatearParaMostrar,
  parsearCalificacion,
  resumenActa,
  validarCorreccion,
  type Escala,
} from './notas'
import './panel.css'

type Borrador = { texto: string; motivo: string; error: string | null; guardando: boolean }

function iniciarBorradores(acta: ActaDto): Record<string, Borrador> {
  return Object.fromEntries(
    acta.alumnos.map((a) => [
      a.inscripcionId,
      { texto: formatearParaMostrar(a.calificacion), motivo: '', error: null, guardando: false },
    ]),
  )
}

export default function NotasActa({ comisionId }: { comisionId: string }) {
  const [acta, setActa] = useState<ActaDto | null>(null)
  const [borradores, setBorradores] = useState<Record<string, Borrador>>({})
  const [cargando, setCargando] = useState(true)
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const [dialogoCierre, setDialogoCierre] = useState(false)
  const idTabla = useId()

  useEffect(() => {
    // El montaje se reinicia con key={comisionId} en App.tsx, así que el estado inicial ya es "cargando".
    let vigente = true
    pedir<ActaDto>(`/notas/comisiones/${encodeURIComponent(comisionId)}/acta`)
      .then((a) => {
        if (!vigente) return
        setActa(a)
        setBorradores(iniciarBorradores(a))
        setErrorGeneral(null)
      })
      .catch((e: unknown) => {
        if (vigente) setErrorGeneral(mensajeDe(e))
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [comisionId])

  if (cargando) return <p role="status">Cargando acta…</p>
  if (!acta) {
    return (
      <p role="alert" className="panel-error">
        {errorGeneral ?? 'No se pudo cargar el acta.'}
      </p>
    )
  }

  const escala: Escala = acta.escala
  const cerrada = acta.estado === 'cerrada'
  const resumen = resumenActa(
    acta.alumnos.map((a) => ({ calificacion: a.calificacion })),
    escala,
  )

  function actualizar(id: string, cambios: Partial<Borrador>) {
    setBorradores((prev) => ({ ...prev, [id]: { ...prev[id], ...cambios } }))
  }

  async function guardar(inscripcionId: string, anterior: string | null) {
    const b = borradores[inscripcionId]
    const parseo = parsearCalificacion(b.texto, escala)
    if (!parseo.ok) {
      actualizar(inscripcionId, { error: parseo.error })
      return
    }
    const errores = validarCorreccion({ anterior, nueva: parseo.valor, motivo: b.motivo })
    if (errores.length > 0) {
      actualizar(inscripcionId, { error: errores[0] })
      return
    }
    actualizar(inscripcionId, { error: null, guardando: true })
    try {
      await pedir(`/notas/actas/${encodeURIComponent(acta!.actaId)}/calificaciones/${encodeURIComponent(inscripcionId)}`, {
        metodo: 'PUT',
        cuerpo: { calificacion: parseo.valor, motivo: b.motivo.trim() || undefined },
      })
      setActa((prev) =>
        prev
          ? {
              ...prev,
              alumnos: prev.alumnos.map((a) =>
                a.inscripcionId === inscripcionId ? { ...a, calificacion: parseo.valor } : a,
              ),
            }
          : prev,
      )
      setBorradores((prev) => ({ ...prev, [inscripcionId]: { ...prev[inscripcionId], motivo: '', guardando: false } }))
      setAviso('Calificación guardada.')
    } catch (e) {
      actualizar(inscripcionId, { error: mensajeDe(e), guardando: false })
    }
  }

  async function cerrar() {
    try {
      await pedir(`/notas/actas/${encodeURIComponent(acta!.actaId)}/cierre`, { metodo: 'POST' })
      setActa({ ...acta!, estado: 'cerrada' })
      setAviso('Acta cerrada. Las correcciones requieren reapertura.')
    } catch (e) {
      setErrorGeneral(mensajeDe(e))
    }
  }

  function exportar() {
    const contenido = aCsv(
      [
        { clave: 'legajo', titulo: 'Legajo' },
        { clave: 'nombre', titulo: 'Estudiante' },
        { clave: 'nota', titulo: 'Calificación' },
        { clave: 'aprobado', titulo: 'Condición' },
      ],
      acta!.alumnos.map((a) => {
        const apr = estaAprobado(a.calificacion, escala)
        return {
          legajo: a.legajoSintetico,
          nombre: a.nombreSintetico,
          nota: formatearParaMostrar(a.calificacion),
          aprobado: apr === null ? 'Sin calificar' : apr ? 'Aprobado' : 'Desaprobado',
        }
      }),
    )
    const url = URL.createObjectURL(new Blob(['﻿' + contenido], { type: 'text/csv;charset=utf-8' }))
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `acta-${comisionId}.csv`
    enlace.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="panel">
      <PageHeader
        titulo="Acta de calificaciones"
        descripcion={`Estado: ${cerrada ? 'Cerrada' : 'Abierta'} · Escala ${escala.minimo} a ${escala.maximo}, hasta ${escala.decimales} decimales, aprobación desde ${escala.notaAprobacion}.`}
      />
      <p className="panel-resumen">
        Cargadas: {resumen.cargadas} · Pendientes: {resumen.pendientes} · Aprobados: {resumen.aprobados} ·
        Desaprobados: {resumen.desaprobados}
      </p>

      <div role="status" aria-live="polite" className="panel-aviso">
        {aviso}
      </div>
      {errorGeneral && <Status tipo="error">{errorGeneral}</Status>}

      <div className="ui-table-wrap">
        <table className="ui-table">
          <caption className="sr-only">Calificaciones de la comisión, una fila por estudiante</caption>
          <thead>
            <tr>
              <th scope="col">Legajo</th>
              <th scope="col">Estudiante</th>
              <th scope="col">Calificación</th>
              <th scope="col">Condición</th>
              <th scope="col">Acción</th>
            </tr>
          </thead>
          <tbody>
            {acta.alumnos.map((a) => {
              const b = borradores[a.inscripcionId]
              const nuevo = parsearCalificacion(b.texto, escala)
              const requiereMotivo =
                a.calificacion !== null && nuevo.ok && nuevo.valor !== a.calificacion
              const campoId = `${idTabla}-nota-${a.inscripcionId}`
              const errorId = `${campoId}-error`
              return (
                <tr key={a.inscripcionId}>
                  <td>{a.legajoSintetico}</td>
                  <td>{a.nombreSintetico}</td>
                  <td>
                    <label className="sr-only" htmlFor={campoId}>
                      Calificación de {a.nombreSintetico}
                    </label>
                    <input
                      id={campoId}
                      inputMode="decimal"
                      autoComplete="off"
                      className="panel-input"
                      value={b.texto}
                      disabled={cerrada || b.guardando}
                      aria-invalid={b.error !== null}
                      aria-describedby={b.error ? errorId : undefined}
                      onChange={(ev) => actualizar(a.inscripcionId, { texto: ev.target.value, error: null })}
                    />
                    {requiereMotivo && (
                      <div className="panel-motivo">
                        <label htmlFor={`${campoId}-motivo`}>Motivo de la corrección</label>
                        <textarea
                          id={`${campoId}-motivo`}
                          rows={2}
                          value={b.motivo}
                          disabled={b.guardando}
                          onChange={(ev) => actualizar(a.inscripcionId, { motivo: ev.target.value, error: null })}
                        />
                      </div>
                    )}
                    {b.error && (
                      <p id={errorId} role="alert" className="panel-error">
                        {b.error}
                      </p>
                    )}
                  </td>
                  <td>
                    {estaAprobado(a.calificacion, escala) === null
                      ? 'Sin calificar'
                      : estaAprobado(a.calificacion, escala)
                        ? 'Aprobado'
                        : 'Desaprobado'}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="panel-boton"
                      disabled={cerrada || b.guardando}
                      onClick={() => guardar(a.inscripcionId, a.calificacion)}
                    >
                      {b.guardando ? 'Guardando…' : `Guardar ${a.nombreSintetico}`}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="ui-row">
        <Button variante="secundario" onClick={exportar}>
          Exportar acta (CSV)
        </Button>
        {!cerrada && (
          <Button variante="peligro" onClick={() => setDialogoCierre(true)}>
            Cerrar acta…
          </Button>
        )}
      </div>

      {/* Cierre irreversible sin reapertura inmediata: confirmacion explicita, el foco entra en "Cancelar". */}
      <Dialog abierto={dialogoCierre} onCerrar={() => setDialogoCierre(false)} titulo="¿Cerrar el acta?">
        <p>
          Al cerrar el acta las calificaciones quedan bloqueadas. Corregir una nota exige reabrir el acta. Confirme que
          todas las calificaciones están verificadas.
        </p>
        <div className="ui-row">
          <Button variante="secundario" onClick={() => setDialogoCierre(false)}>
            Cancelar
          </Button>
          <Button
            variante="peligro"
            onClick={() => {
              setDialogoCierre(false)
              void cerrar()
            }}
          >
            Cerrar acta definitivamente
          </Button>
        </div>
      </Dialog>
    </section>
  )
}
