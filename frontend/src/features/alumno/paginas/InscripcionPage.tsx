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
import {
  AsyncState,
  Button,
  DataTable,
  Dialog,
  FormField,
  PageHeader,
  Panel,
  PortalShell,
  Receipt,
  Status,
  type ColumnaTabla,
} from '../../../ui'

const ETIQUETA_ESTADO: Record<EstadoInscripcion, string> = {
  CONFIRMADA: 'Confirmada',
  EN_ESPERA: 'En lista de espera',
  CANCELADA: 'Cancelada',
}

interface Comprobante {
  id: string
  materia: string
  comision: string
  estado: EstadoInscripcion
  fechaEstado: string
  reciboNumero?: string
}

const claveStorage = (comisionId: string) => `campus-demo:alumno:inscripcion:${comisionId}`

/** Clave de idempotencia por comisión: repetir el mismo clic reutiliza la clave y el servidor responde igual. */
function claveParaComision(comisionId: string): string {
  const existente = window.sessionStorage.getItem(claveStorage(comisionId))
  if (existente) return existente
  const nueva = crypto.randomUUID()
  window.sessionStorage.setItem(claveStorage(comisionId), nueva)
  return nueva
}

function liberarClaveComision(comisionId: string) {
  window.sessionStorage.removeItem(claveStorage(comisionId))
}

function fechaLocal(iso: string): string {
  return new Date(iso).toLocaleDateString('es-AR')
}

export default function InscripcionPage() {
  const [carreras, setCarreras] = useState<OpcionCarrera[] | null>(null)
  const [carreraId, setCarreraId] = useState('')
  const [oferta, setOferta] = useState<Comision[] | null>(null)
  const [inscripciones, setInscripciones] = useState<InscripcionAlumno[] | null>(null)
  const [ocupada, setOcupada] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'info'; texto: string } | null>(null)
  const [comprobante, setComprobante] = useState<Comprobante | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmandoBaja, setConfirmandoBaja] = useState<string | null>(null)
  // Comision pendiente de confirmar: la inscripcion no se envia hasta que el alumno confirma en el dialogo.
  const [pendiente, setPendiente] = useState<Comision | null>(null)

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
    // Si la clave ya existe, un intento anterior de esta comisión falló sin cerrar: el servidor la reconoce.
    const reutilizada = window.sessionStorage.getItem(claveStorage(comision.id)) !== null
    setOcupada(comision.id)
    setAviso(null)
    setError(null)
    const enEspera = comision.cupoDisponible === 0
    try {
      const dato = await apiInscripcion.inscribir(comision.id, claveParaComision(comision.id), carreraId)
      // El POST solo trae el ofertaId: el nombre y el codigo los tomamos de la fila elegida.
      const resultado: InscripcionAlumno = { ...dato, materia: comision.materia, comision: comision.codigoMateria }
      liberarClaveComision(comision.id)
      setInscripciones((previas) => [...(previas ?? []).filter((i) => i.id !== resultado.id), resultado])
      setComprobante({
        id: resultado.id,
        materia: resultado.materia,
        comision: resultado.comision,
        estado: resultado.estado,
        fechaEstado: resultado.fechaEstado,
        reciboNumero: resultado.reciboNumero,
      })
      const base =
        resultado.estado === 'EN_ESPERA'
          ? `Quedaste en lista de espera de ${comision.materia}.`
          : `Inscripción confirmada en ${comision.materia}.${resultado.reciboNumero ? ` Recibo ${resultado.reciboNumero}.` : ''}`
      setAviso({
        tipo: 'exito',
        texto: reutilizada ? `${base} Reutilizamos la operación anterior: no se duplicó.` : base,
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
      setComprobante(null)
      setAviso({ tipo: 'exito', texto: `Cancelaste la inscripción a ${inscripcion.materia}.` })
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No pudimos cancelar la inscripción.')
    } finally {
      setOcupada(null)
      setConfirmandoBaja(null)
    }
  }

  const columnasOferta: ColumnaTabla<Comision>[] = [
    {
      clave: 'materia',
      etiqueta: 'Materia',
      render: (c) => (
        <>
          {c.materia} <span className="texto-suave">({c.codigoMateria})</span>
        </>
      ),
    },
    {
      clave: 'cupo',
      etiqueta: 'Cupo',
      render: (c) => (c.cupoDisponible === 0 ? 'Sin cupo' : `${c.cupoDisponible} disponibles`),
    },
    // El backend no envia turno ni requisitos: la columna Turno se omite y Requisitos dice que no hay dato.
    {
      clave: 'requisitos',
      etiqueta: 'Requisitos',
      render: (c) => {
        if (c.requisitos.length > 0) return c.cumpleRequisitos ? 'Cumplís' : `Falta: ${c.requisitos.join(', ')}`
        return c.cumpleRequisitos ? 'No informado' : 'Oferta cerrada'
      },
    },
    {
      clave: 'accion',
      etiqueta: 'Acción',
      render: (c) => {
        const bloqueada = !c.cumpleRequisitos
        const procesando = ocupada === c.id
        return (
          <Button
            disabled={bloqueada || procesando}
            aria-disabled={bloqueada || undefined}
            aria-busy={procesando || undefined}
            onClick={() => setPendiente(c)}
          >
            {procesando
              ? 'Procesando…'
              : c.cupoDisponible === 0
                ? `Anotarme en lista de espera de ${c.materia}`
                : `Inscribirme en ${c.materia}`}
          </Button>
        )
      },
    },
  ]

  const columnasMis: ColumnaTabla<InscripcionAlumno>[] = [
    { clave: 'materia', etiqueta: 'Materia', render: (i) => i.materia },
    { clave: 'comision', etiqueta: 'Comisión', render: (i) => i.comision },
    {
      clave: 'estado',
      etiqueta: 'Estado',
      render: (i) => (
        <>
          {ETIQUETA_ESTADO[i.estado]} <span className="texto-suave">desde {fechaLocal(i.fechaEstado)}</span>
        </>
      ),
    },
    { clave: 'recibo', etiqueta: 'Recibo', render: (i) => i.reciboNumero ?? '—' },
    {
      clave: 'accion',
      etiqueta: 'Acción',
      render: (i) => {
        if (!i.puedeCancelar) return null
        if (confirmandoBaja !== i.id) {
          return (
            <Button variante="secundario" onClick={() => setConfirmandoBaja(i.id)}>
              Cancelar inscripción a {i.materia}
            </Button>
          )
        }
        return (
          <div className="ui-stack">
            <p style={{ margin: 0 }}>¿Seguro que querés cancelar {i.materia}? Podés volver a inscribirte si hay cupo.</p>
            <div className="ui-row">
              <Button variante="peligro" disabled={ocupada === i.id} onClick={() => void cancelar(i)}>
                Sí, cancelar inscripción
              </Button>
              <Button variante="secundario" onClick={() => setConfirmandoBaja(null)}>
                No, volver
              </Button>
            </div>
          </div>
        )
      },
    },
  ]

  function confirmarPendiente() {
    const comision = pendiente
    setPendiente(null)
    if (comision) void inscribir(comision)
  }

  const estadoOferta = !carreraId ? 'vacio' : oferta === null ? 'cargando' : 'listo'

  return (
    <PortalShell>
      <PageHeader
        titulo="Inscripción a materias"
        descripcion="Elegí una carrera para ver las comisiones. Si no hay cupo, podés anotarte en lista de espera."
      />

      <div className="ui-stack inscripcion-pagina">
        {error ?<Status tipo="error">{error}</Status> : null}
        {aviso ? <Status tipo={aviso.tipo}>{aviso.texto}</Status> : null}
        {comprobante ? (
          <Receipt
            titulo="Comprobante de inscripción"
            codigo={comprobante.id}
            filas={[
              { etiqueta: 'Materia', valor: comprobante.materia },
              { etiqueta: 'Comisión', valor: comprobante.comision },
              { etiqueta: 'Estado', valor: `${ETIQUETA_ESTADO[comprobante.estado]} desde ${fechaLocal(comprobante.fechaEstado)}` },
              { etiqueta: 'Recibo', valor: comprobante.reciboNumero ?? '—' },
            ]}
          />
        ) : null}

        <Panel titulo="Oferta de comisiones">
          <AsyncState
            estado={carreras === null ? 'cargando' : carreras.length === 0 ? 'vacio' : 'listo'}
            textoCargando="Cargando carreras…"
            textoVacio="No hay carreras disponibles para inscribirte. Consultá con la institución cómo habilitar tu carrera."
          >
            <FormField etiqueta="Carrera">
              {(control) => (
                <select
                  {...control}
                  className="ui-field__input"
                  value={carreraId}
                  onChange={(e) => {
                    setCarreraId(e.target.value)
                    setOferta(null)
                  }}
                >
                  <option value="">Elegí una carrera</option>
                  {(carreras ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              )}
            </FormField>
          </AsyncState>
          {carreraId && carreras ? (
            <p className="carrera-elegida">
              Carrera elegida: {carreras.find((c) => String(c.id) === String(carreraId))?.nombre}
            </p>
          ) : null}

          <AsyncState
            estado={estadoOferta}
            textoCargando="Cargando comisiones…"
            textoVacio="Elegí una carrera para ver sus comisiones."
          >
            <DataTable
              caption="Comisiones disponibles para la carrera elegida"
              columnas={columnasOferta}
              filas={oferta ?? []}
              claveFila={(c) => c.id}
              vacio={<p style={{ margin: 0 }}>No hay comisiones abiertas para esta carrera.</p>}
            />
          </AsyncState>
          <p className="ui-field__ayuda">
            Cada inscripción lleva una clave de idempotencia: si repetís el clic, el servidor no la duplica.
          </p>
          <Dialog
            abierto={pendiente !== null}
            onCerrar={() => setPendiente(null)}
            titulo={pendiente && pendiente.cupoDisponible === 0 ? 'Confirmar lista de espera' : 'Confirmar inscripción'}
          >
            {pendiente ? (
              <div className="ui-stack">
                <p style={{ margin: 0 }}>
                  {pendiente.cupoDisponible === 0
                    ? `No hay cupo en ${pendiente.materia} (${pendiente.codigoMateria}). Si confirmás, quedás en lista de espera.`
                    : `Vas a inscribirte en ${pendiente.materia} (${pendiente.codigoMateria}).`}
                </p>
                <div className="ui-row">
                  <Button variante="secundario" onClick={() => setPendiente(null)}>
                    Cancelar
                  </Button>
                  <Button onClick={confirmarPendiente}>
                    {pendiente.cupoDisponible === 0 ? 'Confirmar lista de espera' : 'Confirmar inscripción'}
                  </Button>
                </div>
              </div>
            ) : null}
          </Dialog>
        </Panel>

        <Panel titulo="Mis inscripciones">
          <AsyncState
            estado={inscripciones === null ? 'cargando' : 'listo'}
            textoCargando="Cargando tus inscripciones…"
            textoVacio="Todavía no tenés inscripciones."
          >
            <DataTable
              caption="Historial de tus inscripciones y sus estados"
              columnas={columnasMis}
              filas={inscripciones ?? []}
              claveFila={(i) => i.id}
              vacio={<p style={{ margin: 0 }}>Todavía no tenés inscripciones.</p>}
            />
          </AsyncState>
        </Panel>
      </div>
    </PortalShell>
  )
}
