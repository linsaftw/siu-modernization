import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiInscripcion } from '../api/alumnoApi'

// Mapeo de la API de inscripcion: nombre de materia cruzado con las ofertas y numero de recibo.

function respuesta(cuerpo: unknown, estado = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('apiInscripcion.inscripciones', () => {
  it('muestra el nombre de la materia y el numero del recibo de inscripcion', async () => {
    const rutas: Record<string, unknown> = {
      '/api/demo/v1/inscripcion/solicitudes': [
        { id: 'sol-1', ofertaId: 'OFE-2027-BD1', estado: 'CONFIRMADA', origen: 'ALUMNO', creadaAt: '2026-12-04T10:00:00Z', canceladaAt: null },
      ],
      '/api/demo/v1/inscripcion/ofertas': [
        { ofertaId: 'OFE-2027-BD1', codigo: 'TDS-BD1', nombre: 'Bases de datos I', cupoTotal: 30, lugaresLibres: 29, abierta: true, bajaHasta: null },
      ],
      '/api/demo/v1/inscripcion/solicitudes/sol-1/recibos': [
        { id: 7, numeroRecibo: 'REC-2027-000007', solicitudId: 'sol-1', tipo: 'INSCRIPCION', emitidoAt: '2026-12-04T10:00:00Z', contenido: 'x', sha256: 'h' },
        { id: 9, numeroRecibo: 'REC-2027-000009', solicitudId: 'sol-1', tipo: 'ANULACION', emitidoAt: '2026-12-05T10:00:00Z', contenido: 'y', sha256: 'h2' },
      ],
    }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => respuesta(rutas[url] ?? [])))

    const lista = await apiInscripcion.inscripciones()
    expect(lista).toHaveLength(1)
    expect(lista[0]).toMatchObject({ materia: 'Bases de datos I', comision: 'TDS-BD1', estado: 'CONFIRMADA', reciboNumero: 'REC-2027-000007' })
  })

  it('envia carreraId al inscribirse y traduce el 422 oferta_de_otra_carrera a un mensaje claro', async () => {
    const pedidos: { url: string; cuerpo: string | null }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        pedidos.push({ url, cuerpo: typeof init?.body === 'string' ? init.body : null })
        return new Response(JSON.stringify({ type: 'about:blank', title: 'oferta_de_otra_carrera', status: 422, detail: 'x', codigo: 'oferta_de_otra_carrera' }), {
          status: 422,
          headers: { 'Content-Type': 'application/problem+json' },
        })
      }),
    )

    const error = await apiInscripcion.inscribir('OFE-2027-BD1', 'clave-1', 'OTRA').catch((e: unknown) => e)
    const pedido = pedidos.find((p) => p.url.endsWith('/inscripcion/solicitudes'))
    expect(pedido).toBeDefined()
    expect(JSON.parse(pedido?.cuerpo ?? '{}')).toEqual({ ofertaId: 'OFE-2027-BD1', carreraId: 'OTRA' })
    expect(error).toMatchObject({ estado: 422, codigo: 'oferta_de_otra_carrera' })
    expect((error as Error).message).toMatch(/no pertenece a la carrera/)
  })

  it('cae al ofertaId y deja el recibo vacio si el recibo falla', async () => {
    const rutas: Record<string, { cuerpo: unknown; estado?: number }> = {
      '/api/demo/v1/inscripcion/solicitudes': { cuerpo: [{ id: 'sol-2', ofertaId: 'OFE-X', estado: 'CONFIRMADA', origen: 'ALUMNO', creadaAt: '2026-12-04T10:00:00Z', canceladaAt: null }] },
      '/api/demo/v1/inscripcion/ofertas': { cuerpo: [] },
      '/api/demo/v1/inscripcion/solicitudes/sol-2/recibos': { cuerpo: { codigo: 'X' }, estado: 500 },
    }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => respuesta(rutas[url].cuerpo, rutas[url].estado ?? 200)))

    const [fila] = await apiInscripcion.inscripciones()
    expect(fila).toMatchObject({ materia: 'OFE-X', reciboNumero: undefined })
  })
})
