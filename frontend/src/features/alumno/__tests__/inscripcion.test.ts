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
        { id: 7, solicitudId: 'sol-1', tipo: 'INSCRIPCION', emitidoAt: '2026-12-04T10:00:00Z', contenido: 'x', sha256: 'h' },
        { id: 9, solicitudId: 'sol-1', tipo: 'ANULACION', emitidoAt: '2026-12-05T10:00:00Z', contenido: 'y', sha256: 'h2' },
      ],
    }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => respuesta(rutas[url] ?? [])))

    const lista = await apiInscripcion.inscripciones()
    expect(lista).toHaveLength(1)
    expect(lista[0]).toMatchObject({ materia: 'Bases de datos I', comision: 'TDS-BD1', estado: 'CONFIRMADA', reciboNumero: '7' })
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
