import { useEffect, useId, useState, type FormEvent } from 'react'
import { mensajeDe } from '../docente/api'
import '../docente/panel.css'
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
    <div className="panel-tabla-wrap" tabIndex={0} role="region" aria-label={titulo}>
      <table className="panel-tabla">
        <caption className="sr-only">{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">Grupo</th>
            <th scope="col">Cantidad</th>
          </tr>
        </thead>
        <tbody>
          {celdas.length === 0 ? (
            <tr>
              <td colSpan={2}>Sin datos.</td>
            </tr>
          ) : (
            celdas.map((c) => (
              <tr key={c.clave}>
                <td>{c.clave}</td>
                <td>{textoCelda(c, minimo)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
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
      <h1 id={`${id}-titulo`}>Interoperabilidad</h1>
      <p className="panel-banner">
        Fuentes sintéticas de los sistemas de origen. No se conecta con ningún sistema real: los conectores reales están
        deshabilitados.
      </p>

      {errorGeneral ? (
        <p role="alert" className="panel-error">
          {errorGeneral}
        </p>
      ) : null}
      {aviso ? <p role="status">{aviso}</p> : null}

      <section aria-labelledby={`${id}-fuentes`}>
        <h2 id={`${id}-fuentes`}>Fuentes declaradas</h2>
        {fuentes === null ? <p role="status">Cargando fuentes…</p> : null}
        {fuentes ? (
          <div className="panel-tabla-wrap" tabIndex={0} role="region" aria-labelledby={`${id}-fuentes`}>
            <table className="panel-tabla">
              <thead>
                <tr>
                  <th scope="col">Fuente</th>
                  <th scope="col">Tipos admitidos</th>
                  <th scope="col">Conector real</th>
                </tr>
              </thead>
              <tbody>
                {fuentes.map((f) => (
                  <tr key={f.codigo}>
                    <td>{f.codigo}</td>
                    <td>{f.tipos.join(', ')}</td>
                    <td>{f.conectorReal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section aria-labelledby={`${id}-generar`}>
        <h2 id={`${id}-generar`}>Generar lote sintético</h2>
        <form className="panel-filtros" onSubmit={generar} aria-label="Generar lote sintético" noValidate>
          <label>
            Fuente
            <select className="panel-input" value={fuente} onChange={(e) => setFuente(e.target.value)} required>
              {(fuentes ?? []).map((f) => (
                <option key={f.codigo} value={f.codigo}>
                  {f.codigo}
                </option>
              ))}
            </select>
          </label>
          <label>
            Institución
            <input
              className="panel-input"
              value={institucion}
              inputMode="numeric"
              onChange={(e) => setInstitucion(e.target.value)}
              aria-invalid={errores.institucion ? true : undefined}
              aria-describedby={`${id}-inst-ayuda`}
            />
            <span id={`${id}-inst-ayuda`} className="panel-meta">
              {errores.institucion ?? 'Código numérico de 4 a 8 dígitos.'}
            </span>
          </label>
          <label>
            Período (año)
            <input
              className="panel-input"
              value={periodo}
              inputMode="numeric"
              onChange={(e) => setPeriodo(e.target.value)}
              aria-invalid={errores.periodo ? true : undefined}
              aria-describedby={`${id}-per-ayuda`}
            />
            <span id={`${id}-per-ayuda`} className="panel-meta">
              {errores.periodo ?? 'Entre 2000 y 2100.'}
            </span>
          </label>
          <label>
            Cantidad
            <input
              className="panel-input"
              value={cantidad}
              inputMode="numeric"
              onChange={(e) => setCantidad(e.target.value)}
              aria-invalid={errores.cantidad ? true : undefined}
              aria-describedby={`${id}-cant-ayuda`}
            />
            <span id={`${id}-cant-ayuda`} className="panel-meta">
              {errores.cantidad ?? 'Entre 1 y 5000 registros.'}
            </span>
          </label>
          <label>
            Semilla (opcional)
            <input
              className="panel-input"
              value={semilla}
              inputMode="numeric"
              onChange={(e) => setSemilla(e.target.value)}
              aria-invalid={errores.semilla ? true : undefined}
              aria-describedby={`${id}-sem-ayuda`}
            />
            <span id={`${id}-sem-ayuda`} className="panel-meta">
              {errores.semilla ?? 'Misma semilla, mismos datos sintéticos.'}
            </span>
          </label>
          <button type="submit" className="panel-boton panel-boton--primario" disabled={generando || !fuente}>
            {generando ? 'Generando…' : 'Generar lote'}
          </button>
        </form>
        {generado ? <ResumenLote lote={generado.lote} yaRecibido={generado.yaRecibido} /> : null}
      </section>

      <section aria-labelledby={`${id}-lote`}>
        <h2 id={`${id}-lote`}>Lote, cuarentena y replay</h2>
        <form className="panel-filtros" onSubmit={consultarLote} aria-label="Consultar lote">
          <label>
            Número de lote
            <input
              className="panel-input"
              value={loteIdTexto}
              inputMode="numeric"
              onChange={(e) => setLoteIdTexto(e.target.value)}
              aria-invalid={errores.lote ? true : undefined}
              aria-describedby={`${id}-lote-ayuda`}
            />
            <span id={`${id}-lote-ayuda`} className="panel-meta">
              {errores.lote ?? ''}
            </span>
          </label>
          <button type="submit" className="panel-boton" disabled={consultandoLote}>
            {consultandoLote ? 'Consultando…' : 'Consultar lote'}
          </button>
        </form>

        {lote ? (
          <>
            <ResumenLote lote={lote} />
            <h3>Cuarentena</h3>
            {cuarentena && cuarentena.length === 0 ? <p>No hay registros en cuarentena.</p> : null}
            {motivos.length > 0 ? (
              <ul>
                {motivos.map((m) => (
                  <li key={m.motivo}>
                    {m.motivo}: {m.cantidad}
                  </li>
                ))}
              </ul>
            ) : null}
            {cuarentena && cuarentena.length > 0 ? (
              <div className="panel-tabla-wrap" tabIndex={0} role="region" aria-label="Registros en cuarentena">
                <table className="panel-tabla">
                  <thead>
                    <tr>
                      <th scope="col">Línea</th>
                      <th scope="col">Tipo</th>
                      <th scope="col">Motivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cuarentena.map((r) => (
                      <tr key={r.id}>
                        <td>{r.linea}</td>
                        <td>{r.tipo}</td>
                        <td>{r.motivo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <button type="button" className="panel-boton" onClick={() => void reprocesar()}>
              Reprocesar lote
            </button>
            {reproceso ? (
              <p role="status">
                Reprocesados {reproceso.registrosReprocesados} registros del lote #{reproceso.loteId}.
              </p>
            ) : null}
          </>
        ) : null}
      </section>

      <section aria-labelledby={`${id}-linaje`}>
        <h2 id={`${id}-linaje`}>Linaje de una entidad</h2>
        <form className="panel-filtros" onSubmit={consultarEntidad} aria-label="Consultar linaje">
          <label>
            Número de entidad
            <input
              className="panel-input"
              value={entidadIdTexto}
              inputMode="numeric"
              onChange={(e) => setEntidadIdTexto(e.target.value)}
              aria-invalid={errores.entidad ? true : undefined}
              aria-describedby={`${id}-ent-ayuda`}
            />
            <span id={`${id}-ent-ayuda`} className="panel-meta">
              {errores.entidad ?? ''}
            </span>
          </label>
          <button type="submit" className="panel-boton" disabled={consultandoEntidad}>
            {consultandoEntidad ? 'Consultando…' : 'Ver linaje'}
          </button>
        </form>
        {entidad ? (
          <>
            <p className="panel-meta">
              {entidad.tipo} · clave canónica {entidad.claveCanonica} · primer lote #{entidad.primerLoteId}
            </p>
            <div className="panel-tabla-wrap" tabIndex={0} role="region" aria-label="Registros de origen">
              <table className="panel-tabla">
                <thead>
                  <tr>
                    <th scope="col">Registro</th>
                    <th scope="col">Lote</th>
                    <th scope="col">Fuente</th>
                    <th scope="col">Línea</th>
                    <th scope="col">Rol</th>
                  </tr>
                </thead>
                <tbody>
                  {entidad.linaje.map((l) => (
                    <tr key={l.registroId}>
                      <td>{l.registroId}</td>
                      <td>#{l.loteId}</td>
                      <td>{l.fuente}</td>
                      <td>{l.linea}</td>
                      <td>{l.rol}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </section>

      <section aria-labelledby={`${id}-agregados`}>
        <h2 id={`${id}-agregados`}>Agregados por institución y período</h2>
        <form className="panel-filtros" onSubmit={consultarAgregados} aria-label="Consultar agregados">
          <label>
            Institución
            <input
              className="panel-input"
              value={agregadoInstitucion}
              onChange={(e) => setAgregadoInstitucion(e.target.value)}
            />
          </label>
          <label>
            Período (año)
            <input className="panel-input" value={agregadoPeriodo} onChange={(e) => setAgregadoPeriodo(e.target.value)} />
          </label>
          <button type="submit" className="panel-boton" disabled={consultandoAgregado}>
            {consultandoAgregado ? 'Consultando…' : 'Ver agregados'}
          </button>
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
            <div className="panel-tabla-wrap" tabIndex={0} role="region" aria-label="Calidad por fuente">
              <table className="panel-tabla">
                <thead>
                  <tr>
                    <th scope="col">Fuente</th>
                    <th scope="col">Registros</th>
                    <th scope="col">Aceptados</th>
                    <th scope="col">Duplicados</th>
                    <th scope="col">Cuarentena</th>
                  </tr>
                </thead>
                <tbody>
                  {agregado.calidadPorFuente.map((c) => (
                    <tr key={c.fuente}>
                      <td>{c.fuente}</td>
                      <td>{c.totalRegistros}</td>
                      <td>{c.aceptados}</td>
                      <td>{c.duplicados}</td>
                      <td>{c.quarantine}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </section>
    </section>
  )
}
