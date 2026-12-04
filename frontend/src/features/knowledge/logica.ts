// Logica pura del modulo knowledge (sin React ni red). Testeada en logica.test.ts.

export const SCOPES = ['NATIONAL', 'INSTITUTION', 'COURSE', 'PRIVATE'] as const
export type Scope = (typeof SCOPES)[number]

export const ETIQUETA_SCOPE: Record<Scope, string> = {
  NATIONAL: 'Nacional',
  INSTITUTION: 'Institución',
  COURSE: 'Curso',
  PRIVATE: 'Privado',
}

export const LICENCIAS_APORTE = ['CC-BY-4.0', 'CC-BY-SA-4.0', 'CC0-1.0'] as const
export const VERSIONES = ['PREPRINT', 'ACCEPTED', 'PUBLISHED'] as const
export const ORIGENES = ['CROSSREF', 'OPENALEX', 'FIXTURE'] as const
export const RETRACTACIONES = ['NONE', 'RETRACTED', 'CORRECTION', 'EXPRESSION_OF_CONCERN'] as const
export const DECISIONES = ['APPROVE', 'REJECT', 'OBJECT'] as const

// Limites por defecto del backend (knowledge/index.ts). Son configurables por entorno; se muestran como referencia.
export const LIMITES_REFERENCIA = { llamadasDia: 200, tokensDia: 500_000 } as const

export const MAX_CONSULTA = 500
export const MAX_APORTE = 4000
export const MAX_REGISTROS = 100

const PATRON_DOI = /^10\.\d{4,9}\/\S+$/

/** Devuelve un mensaje de error si el DOI no tiene forma valida; undefined si pasa. Solo es pista: el backend canonicaliza. */
export function validarDoi(doi: string): string | undefined {
  const t = doi.trim()
  if (t === '') return 'Ingrese un DOI.'
  if (!PATRON_DOI.test(t)) return 'El DOI debe tener la forma 10.NNNN/sufijo.'
  return undefined
}

export type CuotaVisible = {
  limite: number
  usado: number
  restante: number
  porcentajeUsado: number
  agotada: boolean
}

export function cuotaVisible(limite: number, usado: number): CuotaVisible {
  const usadoSeguro = Math.max(0, usado)
  const restante = Math.max(0, limite - usadoSeguro)
  const porcentajeUsado = limite <= 0 ? 100 : Math.min(100, Math.round((usadoSeguro / limite) * 100))
  return { limite, usado: usadoSeguro, restante, porcentajeUsado, agotada: restante === 0 }
}

/** Regla de UI: el revisor no puede ser el autor (el backend responde 422 REVISOR_ES_AUTOR). */
export function puedeRevisar(autorId: string | undefined, revisorId: string): boolean {
  const revisor = revisorId.trim()
  if (revisor === '') return false
  if (autorId === undefined) return true
  return autorId.trim() !== revisor
}

export type RespuestaEstado = 'SUPPORTED' | 'ABSTAINED' | 'ERROR'

export function etiquetaRespuesta(estado: RespuestaEstado): string {
  switch (estado) {
    case 'SUPPORTED':
      return 'Respuesta con citas'
    case 'ABSTAINED':
      return 'Abstención: sin evidencia suficiente'
    case 'ERROR':
      return 'Error al responder'
  }
}

export type FuenteRadar = { disciplina: string; version: string }

export type FilaRadar = { disciplina: string; total: number; porVersion: Record<string, number> }

/** Agrupa fuentes por disciplina y version para el radar academico. Orden alfabetico estable. */
export function agruparRadar(fuentes: readonly FuenteRadar[]): FilaRadar[] {
  const mapa = new Map<string, FilaRadar>()
  for (const f of fuentes) {
    const fila = mapa.get(f.disciplina) ?? { disciplina: f.disciplina, total: 0, porVersion: {} }
    fila.total += 1
    fila.porVersion[f.version] = (fila.porVersion[f.version] ?? 0) + 1
    mapa.set(f.disciplina, fila)
  }
  return [...mapa.values()].sort((a, b) => a.disciplina.localeCompare(b.disciplina, 'es'))
}

/** Filtra la biblioteca local por texto (titulo o DOI), sin distinguir mayusculas. */
export function filtrarBiblioteca<T extends { titulo: string; doiCrudo: string }>(items: readonly T[], texto: string): T[] {
  const q = texto.trim().toLocaleLowerCase('es')
  if (q === '') return [...items]
  return items.filter((i) => i.titulo.toLocaleLowerCase('es').includes(q) || i.doiCrudo.toLocaleLowerCase('es').includes(q))
}
