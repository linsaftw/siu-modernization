// Tablero de gestión (W02): publicación de agregados con supresión de grupos pequeños.

import type { FilaAgregadaDto } from '../docente/api'

export const MINIMO_GRUPO = 5

export type FilaPublicada = {
  grupo: string
  poblacion: number | null
  retencionPct: string | null
  suprimido: boolean
}

// Retención con un decimal, aritmética entera (décimas de punto), coma decimal.
export function porcentajeDecimal(parte: number, total: number): string {
  if (total === 0) return '0,0'
  const decimas = Math.round((parte * 1000) / total)
  return `${Math.floor(decimas / 10)},${decimas % 10}`
}

export function publicarAgregados(
  filas: ReadonlyArray<FilaAgregadaDto>,
  minimo: number = MINIMO_GRUPO,
): FilaPublicada[] {
  return filas.map((f) => {
    if (!Number.isInteger(f.poblacion) || !Number.isInteger(f.retenidos) || f.retenidos > f.poblacion || f.retenidos < 0) {
      throw new RangeError(`Agregado inconsistente en el grupo ${f.grupo}.`)
    }
    if (f.poblacion < minimo) {
      return { grupo: f.grupo, poblacion: null, retencionPct: null, suprimido: true }
    }
    return {
      grupo: f.grupo,
      poblacion: f.poblacion,
      retencionPct: porcentajeDecimal(f.retenidos, f.poblacion),
      suprimido: false,
    }
  })
}
