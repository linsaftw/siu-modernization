// Tablero de gestión (W02): publicación de agregados con supresión de grupos pequeños.

export const MINIMO_GRUPO = 5

// Forma real que devuelve /tablero/agregados: un grupo suprimido llega con poblacion y retenidos null.
export type FilaAgregadaRecibida = {
  grupo: string
  poblacion: number | null
  retenidos: number | null
  suprimido?: boolean
}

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
  filas: ReadonlyArray<FilaAgregadaRecibida>,
  minimo: number = MINIMO_GRUPO,
): FilaPublicada[] {
  return filas.map((f) => {
    // El backend ya suprimio el grupo (k-anonimato): no hay cifras que validar ni que mostrar.
    if (f.suprimido === true) {
      return { grupo: f.grupo, poblacion: null, retencionPct: null, suprimido: true }
    }
    const { poblacion, retenidos } = f
    if (poblacion === null || retenidos === null || !Number.isInteger(poblacion) || !Number.isInteger(retenidos)
      || retenidos > poblacion || retenidos < 0) {
      throw new RangeError(`Agregado inconsistente en el grupo ${f.grupo}.`)
    }
    if (poblacion < minimo) {
      return { grupo: f.grupo, poblacion: null, retencionPct: null, suprimido: true }
    }
    return {
      grupo: f.grupo,
      poblacion,
      retencionPct: porcentajeDecimal(retenidos, poblacion),
      suprimido: false,
    }
  })
}
