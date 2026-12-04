import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button, DataTable, FormField, PageHeader, Panel, Receipt, Status } from '../../ui'
import { mensajeDe, pedir } from '../docente/api'
import {
  ARAUCANO_COLUMNAS,
  ARAUCANO_LAYOUT,
  ARAUCANO_SEPARADOR,
  clavePeriodo,
  contarFilas,
  sha256Hex,
  validarSalida,
  type ConteoFilas,
  type ResultadoValidacion,
} from './araucano'

// Entrada del historial de la sesion: solo lo que el navegador generó, no un registro oficial.
// La institucion no se elige en pantalla: el backend la toma de la sesion (403 si no coincide).
type EntradaHistorial = {
  id: string
  periodo: string
  validas: number
  rechazadas: number
  hash: string | null
  valido: boolean
}

// Pantalla por etapas: catalogo, periodo, validacion, generacion, historial y descarga.
// Formato: el mismo que emite AraucanoExportService (PROVISIONAL-V0): separador "|", sin encabezado, CRLF, UTF-8.
// El layout oficial de SIU-Araucano no esta verificado; la pantalla lo declara en cada paso.
// Archivo 1 (oferta) como salida de la pantalla; el backend exige rol administrador para exportar.
const ARCHIVO_SALIDA = 1

// Forma de la respuesta de POST /araucano/periodos/{anio}/exportaciones (sin contenido).
type ExportacionApi = { id: number; registros: number; sha256: string }

export default function Araucano() {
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
      // Exportar es idempotente en el backend: repetirla devuelve el mismo archivo de la sesion.
      const anio = Number(periodo.slice(0, 4))
      const exportaciones = await pedir<ExportacionApi[]>(`/araucano/periodos/${anio}/exportaciones`, {
        metodo: 'POST',
        cuerpo: { archivos: [ARCHIVO_SALIDA], codificacion: 'UTF-8' },
      })
      const exportacion = exportaciones[0]
      if (!exportacion) throw new Error('La exportación no devolvió archivos.')
      const texto = await pedir<string>(`/araucano/exportaciones/${exportacion.id}/contenido`, { texto: true })
      const v = validarSalida(texto, ARAUCANO_COLUMNAS)
      const c = contarFilas(texto, ARAUCANO_COLUMNAS)
      const h = await sha256Hex(texto)
      setValidacion(v)
      setConteo(c)
      setHash(h)
      setDescarga(v.valido ? URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' })) : null)
      secuencia.current += 1
      const entrada: EntradaHistorial = {
        id: String(secuencia.current),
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
        Layout {ARAUCANO_LAYOUT}: formato provisional, no verificado contra el manual oficial de SIU-Araucano. Salida
        sintética, no apta para Araucano real.
      </Status>

      <Panel titulo="1. Catálogo">
        <p className="ui-field__ayuda">
          Archivo 1 (oferta académica), {ARAUCANO_COLUMNAS.length} campos separados por "{ARAUCANO_SEPARADOR}", sin
          encabezado, un registro por línea: {ARAUCANO_COLUMNAS.join(ARAUCANO_SEPARADOR)}
        </p>
      </Panel>

      <Panel titulo="2. Período y generación">
        <form className="ui-stack" onSubmit={generar} aria-label="Parámetros de la salida" noValidate>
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
                { etiqueta: 'Layout', valor: `${ARAUCANO_LAYOUT} (provisional)` },
                { etiqueta: 'SHA-256', valor: hash ?? 'No disponible en este navegador' },
              ]}
              codigo={`araucano:${periodo}`}
            />
            <div className="ui-row">
              <a className="ui-button ui-button--primario" href={descarga} download={`araucano-${periodo}-archivo1.txt`}>
                Descargar archivo 1 (.txt)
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
