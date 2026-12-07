// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import FactoryPanel from './FactoryPanel'
import { etiquetaPresupuesto, SIN_CAPACIDAD } from './factoryModel'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const BASE = '/api/demo/v1/factory'

const informe = {
  source: 'fixture-sintetico',
  run_id: 'run-1',
  state: 'ok',
  open_attempts: [],
  errors: [],
  metrics: {
    attempts_total: 1,
    attempts_closed: 1,
    attempts_open: 0,
    peak_distinct_agents: 1,
    wall_seconds: 1,
    agent_seconds: 1,
    cost: { status: 'unknown', known_total: 'unknown', unknown_count: 0 },
    budget: { limit: null, exceeded: null },
    duplicate_events: 0,
  },
}

const sinImplementar = {
  status: 501,
  cuerpo: {
    codigo: 'CAPACIDAD_NO_IMPLEMENTADA',
    mensaje: 'stacktrace interno en /srv/app/internal',
  },
}

interface RespuestaMock {
  readonly status?: number
  readonly cuerpo?: unknown
}

const POR_DEFECTO: Record<string, RespuestaMock> = {
  [`${BASE}/estado`]: { cuerpo: { disponible: true, run_id: 'run-1', motivo: null, informe } },
  [`${BASE}/ledger`]: { cuerpo: { disponible: true, run_id: 'run-1', motivo: null, total: 1, invalidas: 0, offset: 0, limit: 1, eventos: [] } },
  [`${BASE}/presupuesto`]: {
    cuerpo: {
      disponible: true, run_id: 'run-1', motivo: null, origen: 'informe.json',
      presupuesto: { limite: '1.00', consumo: '0.35', estado_costo: 'known', excedido: false },
    },
  },
  [`${BASE}/dag`]: {
    cuerpo: {
      disponible: true, run_id: 'run-1', motivo: null, origen: 'plan.json', base_sha: 'base-1',
      orden: ['t1', 't2'], total: 2, offset: 0, limit: 100,
      tareas: [
        { id: 't1', owner: 'agente-1', deps: [], paths: ['a.ts'] },
        { id: 't2', owner: 'agente-2', deps: ['t1'], paths: ['b.ts'] },
      ],
    },
  },
  [`${BASE}/dag/dry-run`]: sinImplementar,
  [`${BASE}/baseline`]: {
    cuerpo: {
      disponible: true, run_id: 'run-1', motivo: null, origen: 'redgreen.json',
      baseline: {
        veredicto: 'PASS', etiqueta: 'real', motivo: 'ok', test_hash: 'hash-1',
        rojo: { exitCode: 1, timedOut: false, durationMs: 1, tap: { tests: 2, pass: 0, fail: 2, skipped: 0 } },
        verde: { exitCode: 0, timedOut: false, durationMs: 1, tap: { tests: 2, pass: 2, fail: 0, skipped: 0 } },
      },
    },
  },
  [`${BASE}/cancelacion`]: sinImplementar,
  [`${BASE}/revision`]: {
    cuerpo: {
      disponible: true, run_id: 'run-1', motivo: null, origen: 'pr-draft.md',
      revision: {
        run_id: 'run-1', base_sha: 'base-1', head_sha: 'head-1', artifact_hash: 'sha-1',
        revisor: null, decision: 'APPROVE', hallazgos: 0, aprobada_para_este_sha: true,
        artefactos: [{ path: 'a.ts', sha256: 'sha-1' }],
      },
      total: 1, offset: 0, limit: 100, artefactos: [{ path: 'a.ts', sha256: 'sha-1' }],
    },
  },
  [`${BASE}/licencias`]: {
    cuerpo: {
      disponible: true, motivo: null, origen: 'docs/release/sbom-*.json', sboms: 2,
      total: 3, offset: 0, limit: 100,
      filas: [{ proyecto: 'alpha', licencia: 'MIT', componentes: 3, clasificacion: 'permitida' }],
      componentes_sin_licencia: 0, licencias_prohibidas: 0,
    },
  },
  [`${BASE}/controles`]: {
    cuerpo: {
      disponible: true, motivo: null, origen: 'codigo de scripts/factory', ejecuta_desde_api: false,
      controles: [
        { id: 'secretos', titulo: 'Redaccion de secretos', estado: 'activo', evidencia: 'runner.mts:scrub', detalle: 'sin salida cruda' },
        { id: 'inyeccion', titulo: 'Sin shell', estado: 'activo', evidencia: 'runner.mts:runTest', detalle: 'shell false' },
        { id: 'sandbox', titulo: 'Raices permitidas', estado: 'activo', evidencia: 'runner.mts:validateTestFile', detalle: 'timeout' },
      ],
      allowlist: { acciones_aprobadas: ['plan'], origen: 'allowlist.mts' },
    },
  },
}

function claveUrl(entrada: string | URL | Request): string {
  const texto = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.pathname : entrada.url
  return texto.split('?')[0] ?? ''
}

function instalarFetch(cambios: Record<string, RespuestaMock> = {}) {
  const rutas = { ...POR_DEFECTO, ...cambios }
  const espia = vi.fn((entrada: string | URL | Request) => {
    const ruta = rutas[claveUrl(entrada)] ?? { status: 404, cuerpo: { codigo: 'RUTA_NO_PREVISTA' } }
    return Promise.resolve(json(ruta.cuerpo ?? {}, ruta.status ?? 200))
  })
  vi.stubGlobal('fetch', espia)
  return espia
}

function todoNoDisponible(): Record<string, RespuestaMock> {
  const cambios: Record<string, RespuestaMock> = {}
  for (const [ruta, respuesta] of Object.entries(POR_DEFECTO)) {
    if (respuesta.status === 501) continue
    const cuerpo = respuesta.cuerpo as Record<string, unknown>
    cambios[ruta] = {
      cuerpo: {
        disponible: false, run_id: null, motivo: 'sin artefactos verificables',
        ...(typeof cuerpo.presupuesto === 'object' ? { presupuesto: null } : {}),
        ...(typeof cuerpo.baseline === 'object' ? { baseline: null } : {}),
        ...(typeof cuerpo.revision === 'object' ? { revision: null, total: 0, offset: 0, limit: 100, artefactos: [] } : {}),
        ...(typeof cuerpo.dag === 'object' ? { total: 0, offset: 0, limit: 100, tareas: [] } : {}),
        ...(typeof cuerpo.licencias === 'object' ? { total: 0, offset: 0, limit: 100, filas: [] } : {}),
        ...(typeof cuerpo.controles === 'object' ? { controles: [], allowlist: { acciones_aprobadas: [], origen: '' } } : {}),
        ...(typeof cuerpo.informe === 'object' ? { informe: null } : {}),
        ...(typeof cuerpo.eventos === 'object' ? { total: 0, invalidas: 0, offset: 0, limit: 1, eventos: [] } : {}),
      },
    }
  }
  return cambios
}

async function montarMatriz(cambios: Record<string, RespuestaMock> = {}): Promise<HTMLElement> {
  instalarFetch(cambios)
  render(<FactoryPanel />)
  return screen.findByRole('table', { name: 'Evidencia por capacidad' })
}

describe('FactoryPanel: error accionable y sin detalles crudos', () => {
  it('traduce HTTP 500 y ofrece reintento sin trazas ni códigos crudos', async () => {
    const user = userEvent.setup()
    const fallo: RespuestaMock = { status: 500, cuerpo: { mensaje: 'stacktrace interno' } }
    const fetchEspia = instalarFetch(Object.fromEntries(Object.keys(POR_DEFECTO).map((ruta) => [ruta, fallo])))
    render(<FactoryPanel />)

    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('servidor')
    expect(alerta.textContent).not.toContain('HTTP 500')
    expect(alerta.textContent).not.toContain('stacktrace interno')
    const reintentar = screen.getByRole('button', { name: 'Reintentar' })
    expect(screen.getByRole('heading', { level: 1, name: 'Fabrica de ingenieria (panel tecnico)' })).toBeTruthy()

    const llamadasAntes = fetchEspia.mock.calls.length
    await user.click(reintentar)
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(fetchEspia.mock.calls.length).toBeGreaterThan(llamadasAntes)
  })

  it('un fallo de red anuncia conexión con reintento', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('Failed to fetch at /api/demo/v1/factory/estado'))))
    render(<FactoryPanel />)

    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('conexión')
    expect(alerta.textContent).not.toContain('/api/demo/v1/factory/estado')
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('con respuesta válida muestra la tabla de métricas y ninguna alerta', async () => {
    instalarFetch()
    render(<FactoryPanel />)

    expect(await screen.findByRole('table', { name: 'Metricas del run' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('lleva el foco al botón de reintento cuando falla la carga', async () => {
    const fallo: RespuestaMock = { status: 500, cuerpo: { mensaje: 'interno' } }
    instalarFetch(Object.fromEntries(Object.keys(POR_DEFECTO).map((ruta) => [ruta, fallo])))
    render(<FactoryPanel />)
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' })
    expect(document.activeElement).toBe(reintentar)
  })
})

describe('FactoryPanel: capacidades D01-D05 con datos reales y 501 explícitos', () => {
  it('D01: muestra el DAG consumido y el dry-run 501 sin traza del servidor', async () => {
    const matriz = await montarMatriz()
    expect(matriz.textContent).toContain('DAG de ejecución')
    expect(matriz.textContent).toContain('t1, t2')
    expect(matriz.textContent).toContain('base SHA base-1')
    expect(matriz.textContent).toContain('Dry-run')
    expect(matriz.textContent).toContain(SIN_CAPACIDAD)
    expect(document.body.textContent).not.toContain('stacktrace interno')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('D02: muestra el veredicto y las corridas roja/verde del artefacto', async () => {
    const matriz = await montarMatriz()
    expect(matriz.textContent).toContain('Baseline rojo/verde con evidencia')
    expect(matriz.textContent).toContain('veredicto PASS')
    expect(matriz.textContent).toContain('rojo 0/2')
    expect(matriz.textContent).toContain('verde 2/2')
  })

  it('D03: usa el presupuesto del endpoint y marca la cancelación 501 como no disponible', async () => {
    const matriz = await montarMatriz()
    expect(matriz.textContent).toContain('Control de presupuesto: limite 1.00; consumo 0.35; dentro del limite')
    expect(matriz.textContent).toContain('Cancelación de ejecución')
    expect(matriz.textContent).toContain(`${SIN_CAPACIDAD} (no hay leases persistidos ni permisos por tarea)`)
    expect(document.body.textContent).not.toContain('stacktrace interno')
  })

  it('D04: muestra los controles declarados con su evidencia', async () => {
    const matriz = await montarMatriz()
    for (const texto of [
      'Gestión de secretos: control activo declarado en runner.mts:scrub',
      'Protección contra inyección: control activo declarado en runner.mts:runTest',
      'Aislamiento sandbox: control activo declarado en runner.mts:validateTestFile',
    ]) {
      expect(matriz.textContent).toContain(texto)
    }
  })

  it('D05: muestra SHA, SBOM, licencias y paginación del inventario', async () => {
    const matriz = await montarMatriz()
    expect(matriz.textContent).toContain('Revisión con SHA')
    expect(matriz.textContent).toContain('SHA head-1')
    expect(matriz.textContent).toContain('mostrando 1-3 de 3')
    expect(matriz.textContent).toContain('SBOM')
    expect(matriz.textContent).toContain('2 SBOM; 3 componentes')
    expect(matriz.textContent).toContain('Licencias del artefacto')
    expect(matriz.textContent).toContain('alpha: MIT (3)')
  })

  it('con disponible:false no imprime datos verdes: cada capacidad se marca como no disponible', async () => {
    const matriz = await montarMatriz(todoNoDisponible())
    const coincidencias = matriz.textContent?.match(/capacidad no disponible en esta versión/g) ?? []
    expect(coincidencias.length).toBeGreaterThanOrEqual(8)
    expect(matriz.textContent).not.toContain('veredicto PASS')
    expect(matriz.textContent).not.toContain('Control de presupuesto:')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('mantiene visibles las ausencias aunque no haya informe disponible', async () => {
    const matriz = await montarMatriz({
      [`${BASE}/estado`]: { cuerpo: { disponible: false, run_id: null, motivo: 'sin artefactos', informe: null } },
      [`${BASE}/presupuesto`]: { cuerpo: { disponible: false, run_id: null, motivo: 'sin artefactos', presupuesto: null } },
    })
    expect(matriz.textContent).toContain('Presupuesto sin límite registrado en el informe')
    expect(matriz.textContent).toContain('Dry-run')
    expect(matriz.textContent).toContain(SIN_CAPACIDAD)
  })

  it('la etiqueta de presupuesto distingue límite superado de consumo desconocido', () => {
    const base = {
      ...informe.metrics,
      cost: { status: 'known' as const, known_total: '0.35', unknown_count: 0 },
      budget: { limit: '1.00', exceeded: false },
    }
    expect(etiquetaPresupuesto({ ...base, budget: { limit: '1.00', exceeded: true } })).toContain('limite superado')
    expect(etiquetaPresupuesto({ ...base, cost: { status: 'unknown' as const, known_total: 'unknown', unknown_count: 2 } }))
      .toContain('consumo desconocido')
  })
})
