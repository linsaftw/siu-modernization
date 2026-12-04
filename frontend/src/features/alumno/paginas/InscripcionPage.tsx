import { useEffect, useState } from 'react'
import {
  apiInscripcion,
  apiPreinscripcion,
  ErrorApi,
  type Comision,
  type EstadoInscripcion,
  type InscripcionAlumno,
  type OpcionCarrera,
} from '../api/alumnoApi'
import { AvisoEstado, CampoSelect } from '../componentes/CamposAccesibles'

const ETIQUETA_ESTADO: Record<EstadoInscripcion, string> = {
  CONFIRMADA: 'Confirmada',
  EN_ESPERA: 'En lista de espera',
  CANCELADA: 'Cancelada',
}

/** Clave de idempotencia por comisión: repetir el mismo clic reutiliza la clave y el servidor responde igual. */
function claveParaComision(comisionId: string): string {
  const nombre = `campus-demo:alumno:inscripcion:${comisionId}`
  const existente = window.sessionStorage.getItem(nombre)
  if (existente) return existente
  const nueva = crypto.randomUUID()
  window.sessionStorage.setItem(nombre, nueva)
  return nueva
}

function liberarClaveComision(comisionId: string) {
  window.sessionStorage.removeItem(`campus-demo:alumno:inscripcion:${comisionId}`)
}

export default function InscripcionPage() {
  const [carreras, setCarreras] = useState<OpcionCarrera[] | null>(null)
  const [carreraId, setCarreraId] = useState('')
  const [oferta, setOferta] = useState<Comision[] | null>(null)
  const [inscripciones, setInscripciones] = useState<InscripcionAlumno[] | null>(null)
  const [ocupada, setOcupada] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'alerta' | 'info'; texto: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmandoBaja, setConfirmandoBaja] = useState<string | null>(null)

  useEffect(() => {
    const controlador = new AbortController()
    apiPreinscripcion
      .carreras(controlador.signal)
      .then(setCarreras)
      .catch((e: unknown) => {
        if (!(e instanceof DOMException)) setError(e instanceof ErrorApi ? e.message : 'No pudimos cargar las carreras.')
      })
    apiInscripcion
      .inscripciones(controlador.signal)
      .then(setInscripciones)
      .catch((e: unknown) => {
        if (!(e instanceof DOMException)) setError(e instanceof ErrorApi ? e.message : 'No pudimos cargar tus inscripciones.')
      })
    return () => controlador.abort()
  }, [])

  // La oferta anterior se descarta en el cambio de carrera (evento), no dentro del efecto.
  useEffect(() => {
    if (!carreraId) return
    const controlador = new AbortController()
    apiInscripcion
      .oferta(carreraId, controlador.signal)
      .then(setOferta)
      .catch((e: unknown) => {
        if (!(e instanceof DOMException)) setError(e instanceof ErrorApi ? e.message : 'No pudimos cargar la oferta.')
      })
    return () => controlador.abort()
  }, [carreraId])

  async function inscribir(comision: Comision) {
    if (ocupada) return
    setOcupada(comision.id)
    setAviso(null)
    setError(null)
    const enEspera = comision.cupoDisponible === 0
    try {
      const resultado = await apiInscripcion.inscribir(comision.id, claveParaComision(comision.id))
      liberarClaveComision(comision.id)
      setInscripciones((previas) => [...(previas ?? []).filter((i) => i.id !== resultado.id), resultado])
      setAviso({
        tipo: 'exito',
        texto:
          resultado.estado === 'EN_ESPERA'
            ? `Quedaste en lista de espera de ${comision.materia}.`
            : `Inscripción confirmada en ${comision.materia}.${resultado.reciboNumero ? ` Recibo ${resultado.reciboNumero}.` : ''}`,
      })
      setOferta((previa) =>
        previa?.map((c) => (c.id === comision.id ? { ...c, cupoDisponible: Math.max(0, c.cupoDisponible - (enEspera ? 0 : 1)) } : c)) ?? null,
      )
    } catch (e) {
      if (e instanceof ErrorApi && e.estado >= 400 && e.estado < 500 && e.estado !== 409 && e.estado !== 429) {
        liberarClaveComision(comision.id)
      }
      setError(e instanceof ErrorApi ? e.message : 'No pudimos registrar la inscripción. Probá de nuevo.')
    } finally {
      setOcupada(null)
    }
  }

  async function cancelar(inscripcion: InscripcionAlumno) {
    setOcupada(inscripcion.id)
    setError(null)
    setAviso(null)
    try {
      await apiInscripcion.cancelar(inscripcion.id)
      setInscripciones((previas) =>
        previas?.map((i) => (i.id === inscripcion.id ? { ...i, estado: 'CANCELADA', puedeCancelar: false } : i)) ?? null,
      )
      setAviso({ tipo: 'exito', texto: `Cancelaste la inscripción a ${inscripcion.materia}.` })
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No pudimos cancelar la inscripción.')
    } finally {
      setOcupada(null)
      setConfirmandoBaja(null)
    }
  }

  return (
    <main className="alumno-pagina" id="contenido-principal">
      <header className="alumno-encabezado">
        <p className="alumno-encabezado__marca">Campus Abierto Demo</p>
        <h1>Inscripción a materias</h1>
        <p className="alumno-encabezado__ayuda">
          Elegí una carrera para ver las comisiones. Si no hay cupo, podés anotarte en lista de espera.
        </p>
      </header>

      {aviso ? <AvisoEstado tipo={aviso.tipo === 'exito' ? 'exito' : aviso.tipo}>{aviso.texto}</AvisoEstado> : null}
      {error ? <AvisoEstado tipo="alerta">{error}</AvisoEstado> : null}

      <section className="tarjeta" aria-labelledby="titulo-oferta">
        <h2 id="titulo-oferta">Oferta de comisiones</h2>
        {carreras === null ? <p role="status">Cargando carreras…</p> : null}
        {carreras ? (
          <CampoSelect
            id="ins-carrera"
            etiqueta="Carrera"
            value={carreraId}
            onChange={(e) => {
              setCarreraId(e.target.value)
              setOferta(null)
            }}
          >
            <option value="">Elegí una carrera</option>
            {carreras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </CampoSelect>
        ) : null}

        {carreraId && oferta === null ? <p role="status">Cargando comisiones…</p> : null}
        {oferta && oferta.length === 0 ? <p>No hay comisiones abiertas para esta carrera.</p> : null}
        {oferta && oferta.length > 0 ? (
          <div className="tabla-scroll" tabIndex={0} role="region" aria-labelledby="titulo-oferta" >
            <table className="tabla">
              <caption className="sr-only">Comisiones disponibles para la carrera elegida</caption>
              <thead>
                <tr>
                  <th scope="col">Materia</th>
                  <th scope="col">Turno</th>
                  <th scope="col">Cupo</th>
                  <th scope="col">Requisitos</th>
                  <th scope="col">
                    <span className="sr-only">Acción</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {oferta.map((c) => {
                  const sinCupo = c.cupoDisponible === 0
                  const bloqueada = !c.cumpleRequisitos
                  return (
                    <tr key={c.id}>
                      <th scope="row">
                        {c.materia} <span className="texto-suave">({c.codigoMateria})</span>
                      </th>
                      <td>{c.turno}</td>
                      <td>{sinCupo ? 'Sin cupo' : `${c.cupoDisponible} disponibles`}</td>
                      <td>{c.cumpleRequisitos ? 'Cumplís' : `Falta: ${c.requisitos.join(', ')}`}</td>
                      <td>
                        <button
                          type="button"
                          className="boton boton--compacto"
                          disabled={bloqueada || ocupada === c.id}
                          aria-disabled={bloqueada || undefined}
                          aria-busy={ocupada === c.id || undefined}
                          onClick={() => void inscribir(c)}
                        >
                          {ocupada === c.id
                            ? 'Procesando…'
                            : sinCupo
                              ? `Anotarme en lista de espera de ${c.materia}`
                              : `Inscribirme en ${c.materia}`}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="tarjeta" aria-labelledby="titulo-mis">
        <h2 id="titulo-mis">Mis inscripciones</h2>
        {inscripciones === null ? <p role="status">Cargando tus inscripciones…</p> : null}
        {inscripciones && inscripciones.length === 0 ? <p>Todavía no tenés inscripciones.</p> : null}
        {inscripciones && inscripciones.length > 0 ? (
          <div className="tabla-scroll" tabIndex={0} role="region" aria-labelledby="titulo-mis">
            <table className="tabla">
              <caption className="sr-only">Historial de tus inscripciones y sus estados</caption>
              <thead>
                <tr>
                  <th scope="col">Materia</th>
                  <th scope="col">Comisión</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Recibo</th>
                  <th scope="col">
                    <span className="sr-only">Acción</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {inscripciones.map((i) => (
                  <tr key={i.id}>
                    <th scope="row">{i.materia}</th>
                    <td>{i.comision}</td>
                    <td>
                      {ETIQUETA_ESTADO[i.estado]}
                      <span className="texto-suave"> desde {new Date(i.fechaEstado).toLocaleDateString('es-AR')}</span>
                    </td>
                    <td>{i.reciboNumero ?? '—'}</td>
                    <td>
                      {i.puedeCancelar ? (
                        confirmandoBaja === i.id ? (
                          <div className="confirmacion">
                            <p>¿Seguro que querés cancelar {i.materia}? Podés volver a inscribirte si hay cupo.</p>
                            <button
                              type="button"
                              className="boton boton--peligro boton--compacto"
                              disabled={ocupada === i.id}
                              onClick={() => void cancelar(i)}
                            >
                              Sí, cancelar inscripción
                            </button>{' '}
                            <button type="button" className="boton boton--secundario boton--compacto" onClick={() => setConfirmandoBaja(null)}>
                              No, volver
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="boton boton--secundario boton--compacto"
                            onClick={() => setConfirmandoBaja(i.id)}
                          >
                            Cancelar inscripción a {i.materia}
                          </button>
                        )
                      ) : null}
                    </td>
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
