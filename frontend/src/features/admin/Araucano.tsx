import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button, DataTable, FormField, PageHeader, Panel, Receipt, Status } from '../../ui'
import { mensajeDe, pedir } from '../docente/api'
import {
  ARAUCANO_COLUMNAS,
  claveIdempotencia,
  clavePeriodo,
  contarFilas,
  sha256Hex,
  validarSalida,
  type ConteoFilas,
  type ResultadoValidacion,
} from './araucano'

// Entrada del historial de la sesion: solo lo que el navegador generó, no un registro oficial.
type EntradaHistorial = {
  id: string
  institucion: string
  periodo: string
  validas: number
  rechazadas: number
  hash: string | null
  valido: boolean
}

// Pantalla por etapas: catalogo, periodo, validacion, generacion, historial y descarga.
// Datos sinteticos: el formato oficial de Araucano no esta confirmado; las columnas son provisionales.
export default function Araucano() {
  const [institucion, setInstitucion] = useState('INST-DEMO')
  const [periodo, setPeriodo] = useState('2027-1')
  const [errorPeriodo, setErrorPeriodo] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [validacion, setValidacion] = useState<ResultadoValidacion | null>(null)
  const [conteo, setConteo] = useState<ConteoFilas | null>(null)
  const [hash, setHash] = useState<string | null>(null)
  const [descarga, setDescarga] = useState<string | null>(null)
  const [historial, setHistorial] = useState<EntradaHistorial[]>([])
  const secuencia = useRef(0)

  // Libera la URL del archivo anterior y la del desmontaje.
  useEffect(() => {
    return () => {
      if (descarga) URL.revokeObjectURL(descarga)
    }
  }, [descarga])

  async function generar(ev: FormEvent) {
    ev.preventDefault()
    const errPeriodo = clavePeriodo(periodo)
    setErrorPeriodo(errPeriodo)
    if (errPeriodo) return
    setCargando(true)
    setError(null)
    setValidacion(null)
    setConteo(null)
    setHash(null)
    setDescarga(null)
    try {
      // La misma clave de idempotencia devuelve el mismo archivo si se repite la exportacion.
      const texto = await pedir<string>('/araucano/salidas', {
        metodo: 'POST',
        cuerpo: { institucion, periodo },
        idempotencyKey: claveIdempotencia(institucion, periodo),
        texto: true,
      })
      const v = validarSalida(texto, ARAUCANO_COLUMNAS)
      const c = contarFilas(texto, ARAUCANO_COLUMNAS)
      const h = await sha256Hex(texto)
      setValidacion(v)
      setConteo(c)
      setHash(h)
      setDescarga(v.valido ? URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' })) : null)
      secuencia.current += 1
      const entrada: EntradaHistorial = {
        id: String(secuencia.current),
        institucion,
        periodo,
        validas: c.validas,
        rechazadas: c.rechazadas,
        hash: h,
        valido: v.valido,
      }
      setHistorial((prev) => [entrada, ...prev])
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      setCargando(false)
    }
  }

  return (
    <section className="panel">
      <PageHeader
        titulo="Salida Araucano"
        descripcion="Valida la salida por período antes de descargarla. Datos sintéticos: no se envía nada a sistemas reales."
      />
      <Status tipo="alerta">
        Fixture sintético: el layout oficial de archivos de Araucano no está confirmado. Las columnas son provisionales.
      </Status>

      <Panel titulo="1. Catálogo">
        <p className="ui-field__ayuda">Columnas del archivo (provisionales): {ARAUCANO_COLUMNAS.join(';')}</p>
      </Panel>

      <Panel titulo="2. Período y generación">
        <form className="ui-stack" onSubmit={generar} aria-label="Parámetros de la salida" noValidate>
          <FormField etiqueta="Institución">
            {(control) => (
              <input
                {...control}
                className="ui-field__input"
                value={institucion}
                onChange={(e) => setInstitucion(e.target.value)}
                required
              />
            )}
          </FormField>
          <FormField etiqueta="Período" ayuda="Formato AAAA-1, AAAA-2 o AAAA-V" error={errorPeriodo}>
            {(control) => (
              <input
                {...control}
                className="ui-field__input"
                value={periodo}
                onChange={(e) => {
                  setPeriodo(e.target.value)
                  setErrorPeriodo(null)
                }}
                required
              />
            )}
          </FormField>
          <div className="ui-row">
            <Button type="submit" variante="primario" disabled={cargando} aria-disabled={cargando}>
              {cargando ? 'Generando…' : 'Generar salida'}
            </Button>
          </div>
        </form>
        {error ? <Status tipo="error">{error}</Status> : null}
      </Panel>

      <Panel titulo="3. Validación">
        {validacion && conteo ? (
          <div className="ui-stack">
            <Status tipo={validacion.valido ? 'exito' : 'error'}>
              {validacion.valido
                ? `Salida válida: ${conteo.validas} filas válidas, ${conteo.rechazadas} rechazadas, ${validacion.columnas} columnas.`
                : `Salida con errores: ${conteo.validas} filas válidas y ${conteo.rechazadas} rechazadas. No se habilita la descarga.`}
            </Status>
            {!validacion.valido ? (
              <ul>
                {validacion.errores.map((e, i) => (
                  <li key={i}>
                    {e.linea > 0 ? `Línea ${e.linea}: ` : ''}
                    {e.mensaje}
                  </li>
                ))}
                {validacion.duplicados.map((d) => (
                  <li key={d}>Clave duplicada: {d}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <p className="ui-field__ayuda">Todavía no hay una salida validada.</p>
        )}
      </Panel>

      <Panel titulo="4. Historial de la sesión">
        <DataTable
          caption="Generaciones de esta sesión, de la más reciente a la más antigua"
          columnas={[
            { clave: 'periodo', etiqueta: 'Período' },
            { clave: 'institucion', etiqueta: 'Institución' },
            { clave: 'validas', etiqueta: 'Válidas' },
            { clave: 'rechazadas', etiqueta: 'Rechazadas' },
            {
              clave: 'hash',
              etiqueta: 'SHA-256',
              render: (f) => (f.hash ? <code title={f.hash}>{f.hash.slice(0, 12)}…</code> : 'No disponible'),
            },
            { clave: 'resultado', etiqueta: 'Resultado', render: (f) => (f.valido ? 'Válida' : 'Con errores') },
          ]}
          filas={historial}
          claveFila={(f) => f.id}
          vacio={<p style={{ margin: 0 }}>Todavía no se generó ninguna salida en esta sesión.</p>}
        />
      </Panel>

      <Panel titulo="5. Descarga">
        {descarga && conteo ? (
          <div className="ui-stack">
            <Receipt
              titulo="Salida lista para descargar"
              filas={[
                { etiqueta: 'Período', valor: periodo },
                { etiqueta: 'Filas válidas', valor: String(conteo.validas) },
                { etiqueta: 'Filas rechazadas', valor: String(conteo.rechazadas) },
                { etiqueta: 'SHA-256', valor: hash ?? 'No disponible en este navegador' },
              ]}
              codigo={`araucano:${institucion}:${periodo}`}
            />
            <div className="ui-row">
              <a className="ui-button ui-button--primario" href={descarga} download={`araucano-${periodo}.csv`}>
                Descargar CSV
              </a>
            </div>
          </div>
        ) : (
          <p className="ui-field__ayuda">La descarga aparece solo cuando la salida es válida.</p>
        )}
      </Panel>
    </section>
  )
}
