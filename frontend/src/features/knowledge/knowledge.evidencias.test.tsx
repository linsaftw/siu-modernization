import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { olvidarCsrf } from '../acceso/csrf'
import { PortalShell } from '../../ui/PortalShell'
import { BASE_KNOWLEDGE, borrarAportes, responder } from './api'
import KnowledgePage from './KnowledgePage'

const GAPS: readonly string[] = [
  'Edición común compartida',
  'Deduplicación de fuentes',
  'Historial de threads',
  'Verificación de fuga cross-tenant',
  'Citas resolubles con enlace a la fuente',
  'Vista previa de PII',
  'Cancelación de cuota',
  'Borrado de aportes',
]
function contar(html: string, patron: RegExp): number {
  return html.match(patron)?.length ?? 0
}
const json = (datos: unknown) => ({ ok: true, status: 200, json: async () => datos })

describe('KnowledgePage: evidencias visibles de C02-C06', () => {
  const html = renderToStaticMarkup(
    <PortalShell>
      <KnowledgePage />
    </PortalShell>,
  )

  it('muestra en el HTML inicial el texto comprobable de cada gap', () => {
    for (const texto of GAPS) expect(html, `falta evidencia visible: ${texto}`).toContain(texto)
  })

  it('tiene un h1 y subpaneles con encabezados propios', () => {
    expect(contar(html, /<h1\b/g)).toBe(1)
    expect(contar(html, /<h2\b/g)).toBeGreaterThanOrEqual(6)
    for (const id of ['kn-edicion-t', 'kn-dedupe-t', 'kn-hilos-t', 'kn-aislamiento-t', 'kn-pii-t', 'kn-borrado-t', 'kn-cancelar-t']) {
      expect(contar(html, new RegExp(`id="${id}"`, 'g'))).toBe(1)
    }
  })

  it('no inventa rutas REST ni enlaces de proveedor externo', () => {
    expect(BASE_KNOWLEDGE).toBe('/api/demo/v1/knowledge')
    expect(html).not.toContain('/rest/')
    expect(html).not.toContain('ark.ai')
  })
})

describe('cliente knowledge: rutas reales y cancelación', () => {
  beforeEach(() => {
    olvidarCsrf()
    vi.unstubAllGlobals()
  })

  it('borrarAportes solo usa la API propia y muestra conteos, no identificadores', async () => {
    const fetchMock = vi.fn(async (_url: unknown, _init?: unknown) =>
      json({
        estado: 'SUPRIMIDO',
        aportesBorrados: 2,
        revisionesBorradas: 1,
        membresiasBorradas: 0,
        auditoriasAnonimizadas: 1,
        epoch: 3,
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const r = await borrarAportes()
    expect(r).toMatchObject({ estado: 'SUPRIMIDO', aportesBorrados: 2, revisionesBorradas: 1, epoch: 3 })
    const rutas = fetchMock.mock.calls.map((c) => String(c[0]))
    expect(rutas).toContain(`${BASE_KNOWLEDGE}/borrado-sujeto`)
    expect(rutas.every((ruta) => !ruta.includes('/rest'))).toBe(true)
  })

  it('responder propaga AbortSignal al POST de /answers', async () => {
    const fetchMock = vi.fn(async (_url: unknown, _init?: unknown) => json({ estado: 'ABSTAINED' }))
    vi.stubGlobal('fetch', fetchMock)
    const ctrl = new AbortController()
    await responder('INSTITUTION', 'inst-demo', '¿Hay evidencia?', ctrl.signal)
    const llamada = fetchMock.mock.calls.find((c) => String(c[0]).endsWith('/answers'))
    expect(llamada).toBeDefined()
    expect(llamada?.[1]).toMatchObject({ method: 'POST', signal: ctrl.signal })
  })
})
