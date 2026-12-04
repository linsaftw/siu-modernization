// Currícula y correlativas (G07). Cliente de /api/demo/v1/catalogo/* y reglas de presentación.
// La decisión "puede cursar" la toma siempre el backend (POST evaluacion-cursada); aquí solo se ordena y muestra.

import { pedir } from '../docente/api'

export type CarreraDto = {
  id: number
  institucion: string
  codigo: string
  nombre: string
  tituloOtorgado: string
  duracionAnios: number
  estado: 'ACTIVA' | 'INACTIVA'
}

export type PlanDto = {
  id: number
  carreraId: number
  codigo: string
  descripcion: string
  vigenteDesde: string
  estado: 'BORRADOR' | 'VIGENTE' | 'HISTORICO'
  cargaHorariaTotal: number
}

export type Cuatrimestre = 'C1' | 'C2' | 'ANUAL'

export type MateriaDto = {
  id: number
  planId: number
  codigo: string
  nombre: string
  anio: number
  cuatrimestre: Cuatrimestre
  tipo: 'OBLIGATORIA' | 'OPTATIVA'
  cargaHoraria: number
}

export type CorrelatividadDto = {
  id: number
  materiaId: number
  requiereMateriaId: number
  tipo: 'REGULAR' | 'APROBADA'
}

export type FaltanteDto = {
  requiereMateriaId: number
  codigo: string
  nombre: string
  motivo: string
}

export type EvaluacionCursadaDto = {
  materiaId: number
  puedeCursar: boolean
  faltantes: FaltanteDto[]
}

export const RUTA_CATALOGO = '/catalogo'

export const listarCarreras = () => pedir<CarreraDto[]>(`${RUTA_CATALOGO}/carreras`)
export const listarPlanes = (carreraId: number) => pedir<PlanDto[]>(`${RUTA_CATALOGO}/carreras/${carreraId}/planes`)
export const listarMaterias = (planId: number) => pedir<MateriaDto[]>(`${RUTA_CATALOGO}/planes/${planId}/materias`)
export const listarCorrelativas = (planId: number) =>
  pedir<CorrelatividadDto[]>(`${RUTA_CATALOGO}/planes/${planId}/correlativas`)
export const evaluarCursada = (planId: number, materiaId: number, regulares: number[], aprobadas: number[]) =>
  pedir<EvaluacionCursadaDto>(`${RUTA_CATALOGO}/planes/${planId}/evaluacion-cursada`, {
    metodo: 'POST',
    cuerpo: { materiaId, regulares, aprobadas },
  })

const ORDEN_CUATRIMESTRE: Record<Cuatrimestre, number> = { C1: 1, C2: 2, ANUAL: 0 }

const ETIQUETA_CUATRIMESTRE: Record<Cuatrimestre, string> = {
  C1: '1.er cuatrimestre',
  C2: '2.º cuatrimestre',
  ANUAL: 'Anual',
}

export function etiquetaCuatrimestre(c: Cuatrimestre): string {
  return ETIQUETA_CUATRIMESTRE[c]
}

export type GrupoAnio = { anio: number; materias: MateriaDto[] }

// Agrupa por año de la carrera; dentro del año, anuales primero y luego por cuatrimestre y código.
export function agruparPorAnio(materias: ReadonlyArray<MateriaDto>): GrupoAnio[] {
  const porAnio = new Map<number, MateriaDto[]>()
  for (const m of materias) {
    const grupo = porAnio.get(m.anio)
    if (grupo) grupo.push(m)
    else porAnio.set(m.anio, [m])
  }
  return [...porAnio.entries()]
    .sort(([a], [b]) => a - b)
    .map(([anio, lista]) => ({
      anio,
      materias: [...lista].sort(
        (x, y) =>
          ORDEN_CUATRIMESTRE[x.cuatrimestre] - ORDEN_CUATRIMESTRE[y.cuatrimestre] || x.codigo.localeCompare(y.codigo),
      ),
    }))
}

export type Requisitos = { regulares: number[]; aprobadas: number[] }

// Correlativas exigidas para cursar una materia, separadas por tipo (REGULAR / APROBADA).
export function requisitosDe(materiaId: number, correlativas: ReadonlyArray<CorrelatividadDto>): Requisitos {
  const requisitos: Requisitos = { regulares: [], aprobadas: [] }
  for (const c of correlativas) {
    if (c.materiaId !== materiaId) continue
    if (c.tipo === 'REGULAR') requisitos.regulares.push(c.requiereMateriaId)
    else requisitos.aprobadas.push(c.requiereMateriaId)
  }
  return requisitos
}

// Progreso del alumno: aprobar una materia implica regularizarla; quitar la regularidad quita también la aprobación.
export function marcarProgreso(
  actual: { regulares: ReadonlySet<number>; aprobadas: ReadonlySet<number> },
  materiaId: number,
  tipo: 'regular' | 'aprobada',
  activo: boolean,
): { regulares: Set<number>; aprobadas: Set<number> } {
  const regulares = new Set(actual.regulares)
  const aprobadas = new Set(actual.aprobadas)
  if (tipo === 'regular') {
    if (activo) regulares.add(materiaId)
    else {
      regulares.delete(materiaId)
      aprobadas.delete(materiaId)
    }
  } else if (activo) {
    regulares.add(materiaId)
    aprobadas.add(materiaId)
  } else {
    aprobadas.delete(materiaId)
  }
  return { regulares, aprobadas }
}

export function nombresPorId(materias: ReadonlyArray<MateriaDto>): Map<number, string> {
  return new Map(materias.map((m) => [m.id, `${m.codigo} ${m.nombre}`]))
}

// Plan a mostrar por defecto: el vigente; si no hay, el primero de la lista.
export function planPreferido(planes: ReadonlyArray<PlanDto>): PlanDto | null {
  return planes.find((p) => p.estado === 'VIGENTE') ?? planes[0] ?? null
}
