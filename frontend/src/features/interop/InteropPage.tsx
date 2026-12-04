import { useEffect, useId, useState, type FormEvent } from 'react'
import { mensajeDe } from '../docente/api'
import '../docente/panel.css'
import { AsyncState, Button, DataTable, FormField, PageHeader, Status } from '../../ui'
import {
  aEntero,
  cuarentenaPorMotivo,
  generarLoteSintetico,
  leerAgregados,
  leerCuarentena,
  leerLinaje,
  leerLote,
  listarFuentes,
  porcentajeDelTotal,
  reprocesarLote,
  textoCelda,
  validarCantidad,
  validarInstitucion,
  validarPeriodo,
  validarSemilla,
  type Agregado,
  type CeldaAgregada,
  type EntidadResumen,
  type FuenteDto,
  type LoteResumen,
  type RegistroCuarentena,
  type ResultadoReproceso,
} from './interop'

type Errores = Partial<Record<'institucion' | 'periodo' | 'cantidad' | 'semilla' | 'lote' | 'entidad', string>>

function TablaCeldas({ titulo, celdas, minimo }: { titulo: string; celdas: CeldaAgregada[]; minimo: number }) {
  return (
    <DataTable
      caption={titulo}
      columnas={[
        { clave: 'grupo', etiqueta: 'Grupo', render: (c) => c.clave },
        { clave: 'cantidad', etiqueta: 'Cantidad', render: (c) => textoCelda(c, minimo) },
      ]}
      filas={celdas}
      claveFila={(c) => c.clave}
      vacio="Sin datos."
    />
  )
}

function ResumenLote({ lote, yaRecibido }: { lote: LoteResumen; yaRecibido?: boolean }) {
  return (
    <dl className="panel-meta">
      <dt>Lote</dt>
      <dd>
        #{lote.id} · {lote.fuente} · institución {lote.institucion} · período {lote.periodo}
        {yaRecibido ? ' (ya recibido, sin duplicar)' : ''}
      </dd>
      <dt>Registros</dt>
      <dd>
        {lote.totalRegistros} recibidos: {lote.aceptados} aceptados ({porcentajeDelTotal(lote.aceptados, lote.totalRegistros)} %),{' '}
        {lote.duplicados} duplicados, {lote.quarantine} en cuarentena. Reprocesos: {lote.reprocesos}.
      </dd>
    </dl>
  )
}

export default function InteropPage() {
  const id = useId()
  const [fuentes, setFuentes] = useState<FuenteDto[] | null>(null)
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [errores, setErrores] = useState<Errores>({})
  const [aviso, setAviso] = useState<string | null>(null)

  const [fuente, setFuente] = useState('')
  const [institucion, setInstitucion] = useState('20001234')
  const [periodo, setPeriodo] = useState('2027')
  const [cantidad, setCantidad] = useState('200')
  const [semilla, setSemilla] = useState('')
  const [generando, setGenerando] = useState(false)
  const [generado, setGenerado] = useState<{ lote: LoteResumen; yaRecibido: boolean } | null>(null)

  const [loteIdTexto, setLoteIdTexto] = useState('')
  const [lote, setLote] = useState<LoteResumen | null>(null)
  const [cuarentena, setCuarentena] = useState<RegistroCuarentena[] | null>(null)
  const [reproceso, setReproceso] = useState<ResultadoReproceso | null>(null)
  const [consultandoLote, setConsultandoLote] = useState(false)

  const [entidadIdTexto, setEntidadIdTexto] = useState('')
  const [entidad, setEntidad] = useState<EntidadResumen | null>(null)
  const [consultandoEntidad, setConsultandoEntidad] = useState(false)

  const [agregadoInstitucion, setAgregadoInstitucion] = useState('20001234')
  const [agregadoPeriodo, setAgregadoPeriodo] = useState('2027')
  const [agregado, setAgregado] = useState<Agregado | null>(null)
  const [consultandoAgregado, setConsultandoAgregado] = useState(false)

  // Carga única de fuentes declaradas. Sin setState síncrono dentro del efecto.
  useEffect(() => {
    let vigente = true
    listarFuentes()
      .then((lista) => {
        if (!vigente) return
        setFuentes(lista)
        setFuente((previa) => previa || lista[0]?.codigo || '')
      })
      .catch((e: unknown) => {
        if (vigente) setErrorGeneral(mensajeDe(e))
      })
    return () => {
      vigente = false
    }
  }, [])

  function validarGeneracion(): Errores {
    const e: Errores = {}
    const errInst = validarInstitucion(institucion)
    if (errInst) e.institucion = errInst
    const errPer = validarPeriodo(periodo)
    if (errPer) e.periodo = errPer
    const errCant = validarCantidad(cantidad)
    if (errCant) e.cantidad = errCant
    const errSem = validarSemilla(semilla)
    if (errSem) e.semilla = errSem
    return e
  }

  async function generar(ev: FormEvent) {
    ev.preventDefault()
    const e = validarGeneracion()
    setErrores(e)
    if (Object.keys(e).length > 0) return
    setGenerando(true)
    setAviso(null)
    setErrorGeneral(null)
    try {
      const r = await generarLoteSintetico({
        fuente,
        institucion: institucion.trim(),
        periodo: aEntero(periodo),
        cantidad: aEntero(cantidad),
        ...(semilla.trim() ? { semilla: aEntero(semilla) } : {}),
      })
      setGenerado({ lote: r.lote, yaRecibido: r.yaRecibido })
      setLoteIdTexto(String(r.lote.id))
      setAviso(r.yaRecibido ? 'Ese lote ya estaba recibido; no se duplicó.' : 'Lote sintético ingerido.')
    } catch (err) {
      setGenerado(null)
      setErrorGeneral(mensajeDe(err))
    } finally {
      setGenerando(false)
    }
  }

  function idValido(texto: string): number | null {
    return /^\d{1,18}$/.test(texto.trim()) ? Number(texto.trim()) : null
  }

  async function consultarLote(ev: FormEvent) {
    ev.preventDefault()
    const idLote = idValido(loteIdTexto)
    if (idLote === null) {
      setErrores({ lote: 'Ingresá el número de lote (entero positivo).' })
      return
    }
    setErrores({})
    setConsultandoLote(true)
    setReproceso(null)
    setErrorGeneral(null)
    try {
      const [resumen, cuarentenaLote] = await Promise.all([leerLote(idLote), leerCuarentena(idLote)])
      setLote(resumen)
      setCuarentena(cuarentenaLote)
    } catch (err) {
      setLote(null)
      setCuarentena(null)
      setErrorGeneral(mensajeDe(err))
    } finally {
      setConsultandoLote(false)
    }
  }

  async function reprocesar() {
    if (!lote) return
    setErrorGeneral(null)
    try {
      const r = await reprocesarLote(lote.id)
      setReproceso(r)
      setLote(r.lote)
      setCuarentena(await leerCuarentena(lote.id))
      setAviso(`Reproceso del lote #${lote.id}: ${r.registrosReprocesados} registros reprocesados.`)
    } catch (err) {
      setErrorGeneral(mensajeDe(err))
    }
  }

  async function consultarEntidad(ev: FormEvent) {
    ev.preventDefault()
    const idEntidad = idValido(entidadIdTexto)
    if (idEntidad === null) {
      setErrores({ entidad: 'Ingresá el número de entidad (entero positivo).' })
      return
    }
    setErrores({})
    setConsultandoEntidad(true)
    setErrorGeneral(null)
    try {
      setEntidad(await leerLinaje(idEntidad))
    } catch (err) {
      setEntidad(null)
      setErrorGeneral(mensajeDe(err))
    } finally {
      setConsultandoEntidad(false)
    }
  }

  async function consultarAgregados(ev: FormEvent) {
    ev.preventDefault()
    const errInst = validarInstitucion(agregadoInstitucion)
    const errPer = validarPeriodo(agregadoPeriodo)
    if (errInst || errPer) {
      setErrores({ institucion: errInst ?? undefined, periodo: errPer ?? undefined })
      return
    }
    setErrores({})
    setConsultandoAgregado(true)
    setErrorGeneral(null)
    try {
      setAgregado(await leerAgregados(agregadoInstitucion.trim(), aEntero(agregadoPeriodo)))
    } catch (err) {
      setAgregado(null)
      setErrorGeneral(mensajeDe(err))
    } finally {
      setConsultandoAgregado(false)
    }
  }

  const motivos = cuarentena ? cuarentenaPorMotivo(cuarentena) : []

  return (
    <section className="panel interop" aria-labelledby={`${id}-titulo`}>
      <PageHeader
        titulo="Interoperabilidad"
        descripcion="Fuentes sintéticas de los sistemas de origen. No se conecta con ningún sistema real: los conectores reales están deshabilitados."
      />

      {errorGeneral ? <Status tipo="error">{errorGeneral}</Status> : null}
      {aviso ? <Status tipo="info">{aviso}</Status> : null}

      <section aria-labelledby={`${id}-fuentes`}>
        <h2 id={`${id}-fuentes`}>Fuentes declaradas</h2>
        <AsyncState
          estado={fuentes === null ? 'cargando' : 'listo'}
          textoCargando="Cargando fuentes…"
          textoVacio="No hay fuentes declaradas."
        >
          <DataTable
            caption="Fuentes declaradas"
            columnas={[
              { clave: 'fuente', etiqueta: 'Fuente', render: (f) => f.codigo },
              { clave: 'tipos', etiqueta: 'Tipos admitidos', render: (f) => f.tipos.join(', ') },
              { clave: 'conector', etiqueta: 'Conector real', render: (f) => f.conectorReal },
            ]}
            filas={fuentes ?? []}
            claveFila={(f) => f.codigo}
            vacio="No hay fuentes declaradas."
          />
        </AsyncState>
      </section>

      <section aria-labelledby={`${id}-generar`}>
        <h2 id={`${id}-generar`}>Generar lote sintético</h2>
        <form className="panel-filtros" onSubmit={generar} aria-label="Generar lote sintético" noValidate>
          <FormField etiqueta="Fuente">
            {(control) => (
              <select
                {...control}
                className="panel-input"
                value={fuente}
                onChange={(e) => setFuente(e.target.value)}
                required
              >
                {(fuentes ?? []).map((f) => (
                  <option key={f.codigo} value={f.codigo}>
                    {f.codigo}
                  </option>
                ))}
              </select>
            )}
          </FormField>
          <FormField etiqueta="Institución" ayuda="Código numérico de 4 a 8 dígitos." error={errores.institucion ?? null}>
            {(control) => (
              <input
                {...control}
                className="panel-input"
                value={institucion}
                inputMode="numeric"
                onChange={(e) => setInstitucion(e.target.value)}
              />
            )}
          </FormField>
          <FormField etiqueta="Período (año)" ayuda="Entre 2000 y 2100." error={errores.periodo ?? null}>
            {(control) => (
              <input
                {...control}
                className="panel-input"
                value={periodo}
                inputMode="numeric"
                onChange={(e) => setPeriodo(e.target.value)}
              />
            )}
          </FormField>
          <FormField etiqueta="Cantidad" ayuda="Entre 1 y 5000 registros." error={errores.cantidad ?? null}>
            {(control) => (
              <input
                {...control}
                className="panel-input"
                value={cantidad}
                inputMode="numeric"
                onChange={(e) => setCantidad(e.target.value)}
              />
            )}
          </FormField>
          <FormField
            etiqueta="Semilla (opcional)"
            ayuda="Misma semilla, mismos datos sintéticos."
            error={errores.semilla ?? null}
          >
            {(control) => (
              <input
                {...control}
                className="panel-input"
                value={semilla}
                inputMode="numeric"
                onChange={(e) => setSemilla(e.target.value)}
              />
            )}
          </FormField>
          <Button type="submit" disabled={generando || !fuente}>
            {generando ? 'Generando…' : 'Generar lote'}
          </Button>
        </form>
        {generado ? <ResumenLote lote={generado.lote} yaRecibido={generado.yaRecibido} /> : null}
      </section>

      <section aria-labelledby={`${id}-lote`}>
        <h2 id={`${id}-lote`}>Lote, cuarentena y replay</h2>
        <form className="panel-filtros" onSubmit={consultarLote} aria-label="Consultar lote">
          <FormField etiqueta="Número de lote" error={errores.lote ?? null}>
            {(control) => (
              <input
                {...control}
                className="panel-input"
                value={loteIdTexto}
                inputMode="numeric"
                onChange={(e) => setLoteIdTexto(e.target.value)}
              />
            )}
          </FormField>
          <Button type="submit" variante="secundario" disabled={consultandoLote}>
            {consultandoLote ? 'Consultando…' : 'Consultar lote'}
          </Button>
        </form>

        {lote ? (
          <>
            <ResumenLote lote={lote} />
            <h3>Cuarentena</h3>
            {motivos.length > 0 ? (
              <ul>
                {motivos.map((m) => (
                  <li key={m.motivo}>
                    {m.motivo}: {m.cantidad}
                  </li>
                ))}
              </ul>
            ) : null}
            <DataTable
              caption="Registros en cuarentena"
              columnas={[
                { clave: 'linea', etiqueta: 'Línea', render: (r) => r.linea },
                { clave: 'tipo', etiqueta: 'Tipo', render: (r) => r.tipo },
                { clave: 'motivo', etiqueta: 'Motivo', render: (r) => r.motivo },
              ]}
              filas={cuarentena ?? []}
              claveFila={(r) => String(r.id)}
              vacio="No hay registros en cuarentena."
            />
            <Button variante="secundario" onClick={() => void reprocesar()}>
              Reprocesar lote
            </Button>
            {reproceso ? (
              <Status tipo="exito">
                Reprocesados {reproceso.registrosReprocesados} registros del lote #{reproceso.loteId}.
              </Status>
            ) : null}
          </>
        ) : null}
      </section>

      <section aria-labelledby={`${id}-linaje`}>
        <h2 id={`${id}-linaje`}>Linaje de una entidad</h2>
        <form className="panel-filtros" onSubmit={consultarEntidad} aria-label="Consultar linaje">
          <FormField etiqueta="Número de entidad" error={errores.entidad ?? null}>
            {(control) => (
              <input
                {...control}
                className="panel-input"
                value={entidadIdTexto}
                inputMode="numeric"
                onChange={(e) => setEntidadIdTexto(e.target.value)}
              />
            )}
          </FormField>
          <Button type="submit" variante="secundario" disabled={consultandoEntidad}>
            {consultandoEntidad ? 'Consultando…' : 'Ver linaje'}
          </Button>
        </form>
        {entidad ? (
          <>
            <p className="panel-meta">
              {entidad.tipo} · clave canónica {entidad.claveCanonica} · primer lote #{entidad.primerLoteId}
            </p>
            <DataTable
              caption="Registros de origen"
              columnas={[
                { clave: 'registro', etiqueta: 'Registro', render: (l) => l.registroId },
                { clave: 'lote', etiqueta: 'Lote', render: (l) => `#${l.loteId}` },
                { clave: 'fuente', etiqueta: 'Fuente', render: (l) => l.fuente },
                { clave: 'linea', etiqueta: 'Línea', render: (l) => l.linea },
                { clave: 'rol', etiqueta: 'Rol', render: (l) => l.rol },
              ]}
              filas={entidad.linaje}
              claveFila={(l) => String(l.registroId)}
              vacio="Sin registros de origen."
            />
          </>
        ) : null}
      </section>

      <section aria-labelledby={`${id}-agregados`}>
        <h2 id={`${id}-agregados`}>Agregados por institución y período</h2>
        <form className="panel-filtros" onSubmit={consultarAgregados} aria-label="Consultar agregados">
          <FormField etiqueta="Institución" error={errores.institucion ?? null}>
            {(control) => (
              <input
                {...control}
                className="panel-input"
                value={agregadoInstitucion}
                onChange={(e) => setAgregadoInstitucion(e.target.value)}
              />
            )}
          </FormField>
          <FormField etiqueta="Período (año)" error={errores.periodo ?? null}>
            {(control) => (
              <input
                {...control}
                className="panel-input"
                value={agregadoPeriodo}
                onChange={(e) => setAgregadoPeriodo(e.target.value)}
              />
            )}
          </FormField>
          <Button type="submit" variante="secundario" disabled={consultandoAgregado}>
            {consultandoAgregado ? 'Consultando…' : 'Ver agregados'}
          </Button>
        </form>
        {agregado ? (
          <>
            <p className="panel-meta">
              Los grupos con menos de {agregado.minimoGrupo} personas se suprimen para proteger la privacidad.
            </p>
            <TablaCeldas titulo="Entidades por tipo" celdas={agregado.entidadesPorTipo} minimo={agregado.minimoGrupo} />
            <TablaCeldas
              titulo="Entidades por fuente y tipo"
              celdas={agregado.entidadesPorFuenteYTipo}
              minimo={agregado.minimoGrupo}
            />
            <TablaCeldas
              titulo="Actividades por resultado"
              celdas={agregado.actividadesPorResultado}
              minimo={agregado.minimoGrupo}
            />
            <DataTable
              caption="Calidad por fuente"
              columnas={[
                { clave: 'fuente', etiqueta: 'Fuente', render: (c) => c.fuente },
                { clave: 'registros', etiqueta: 'Registros', render: (c) => c.totalRegistros },
                { clave: 'aceptados', etiqueta: 'Aceptados', render: (c) => c.aceptados },
                { clave: 'duplicados', etiqueta: 'Duplicados', render: (c) => c.duplicados },
                { clave: 'cuarentena', etiqueta: 'Cuarentena', render: (c) => c.quarantine },
              ]}
              filas={agregado.calidadPorFuente}
              claveFila={(c) => c.fuente}
              vacio="Sin datos de calidad."
            />
          </>
        ) : null}
      </section>
    </section>
  )
}
