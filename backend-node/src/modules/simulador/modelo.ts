/**
 * Tipos del simulador W03 (port de ModeloSimulacion.java y SimuladorApi.java).
 * Todo es sintetico; ningun campo identifica personas reales.
 * Las horas contratadas, reportadas y asignadas se mantienen separadas a proposito.
 */
import type { Dec } from './decimal.js';

export const TIPOS_RESTRICCION = [
  'CUPO_MINIMO_COMISION',
  'CUPO_MAXIMO_COMISION',
  'HORAS_FRENTE_MAX_DOCENTE',
  'HORAS_TOTAL_MAX_DOCENTE',
  'COMISIONES_MINIMAS_MATERIA',
] as const;
export type TipoRestriccion = (typeof TIPOS_RESTRICCION)[number];

export const CODIGOS_VIOLACION = [
  'SIN_CUPO',
  'SIN_DOCENTE',
  'CUPO_SUPERA_MAXIMO',
  'CUPO_BAJO_MINIMO',
  'FRENTE_SUPERA_MAXIMO',
  'TOTAL_SUPERA_MAXIMO',
  'ASIGNADO_SUPERA_CONTRATADO',
  'COMISIONES_INSUFICIENTES',
] as const;
export type CodigoViolacion = (typeof CODIGOS_VIOLACION)[number];

/** Docente sintetico. horasReportadas null cuando no hay actividad informada. */
export interface Docente {
  readonly id: string;
  readonly codigo: string;
  readonly horasContratadas: Dec;
  readonly horasReportadas: Dec | null;
}

/** Comision con demanda de alumnos y horas semanales. docenteCodigo null = sin docente asignado. */
export interface Comision {
  readonly id: string;
  readonly materia: string;
  readonly comision: string;
  readonly cupoMaximo: number;
  readonly alumnosEsperados: number;
  readonly horasFrente: Dec;
  readonly horasNoDocentes: Dec;
  readonly docenteCodigo: string | null;
}

/** Restriccion del escenario. materia null aplica a todas las materias. */
export interface Restriccion {
  readonly id: string;
  readonly tipo: TipoRestriccion;
  readonly materia: string | null;
  readonly valor: Dec;
}

/** Entrada completa de un escenario. incertidumbre es fraccion (0.1000 = +-10 %). */
export interface Entrada {
  readonly nombre: string;
  readonly semanasDictado: number;
  readonly costoHoraReferencia: Dec;
  readonly incertidumbre: Dec;
  readonly docentes: readonly Docente[];
  readonly comisiones: readonly Comision[];
  readonly restricciones: readonly Restriccion[];
}

/** Bandera de restriccion o consistencia. No es una recomendacion laboral. */
export interface Violacion {
  readonly codigo: CodigoViolacion;
  readonly entidad: string;
  readonly referencia: string;
}

export interface Rango {
  readonly bajo: Dec;
  readonly base: Dec;
  readonly alto: Dec;
}

export interface DocenteResultado {
  readonly codigo: string;
  readonly horasContratadas: Dec;
  readonly horasReportadas: Dec | null;
  readonly comisionesAsignadas: number;
  readonly horasAsignadasFrente: Dec;
  readonly horasAsignadasNoDocentes: Dec;
  readonly horasAsignadasTotal: Dec;
  readonly utilizacionContratadaPct: Dec | null;
  readonly brechaReportadaVsAsignada: Dec | null;
}

export interface MateriaResultado {
  readonly materia: string;
  readonly comisiones: number;
  readonly alumnosEsperados: number;
  readonly cupoTotal: number;
  readonly sinCupoBase: number;
  readonly horasFrenteRequeridas: Dec;
  readonly horasFrenteAsignadas: Dec;
  readonly coberturaFrentePct: Dec | null;
}

export interface ComisionResultado {
  readonly materia: string;
  readonly comision: string;
  readonly cupoMaximo: number;
  readonly alumnosEsperados: number;
  readonly sinCupoBase: number;
  readonly sinCupoAlto: number;
  readonly docenteCodigo: string | null;
  readonly cubierta: boolean;
}

/** Resultado completo. Porcentajes null cuando no hay demanda (no se inventa 100 %). */
export interface Resultado {
  readonly hashEntradas: string;
  readonly alcance: string;
  readonly horasContratadasTotal: Dec;
  readonly horasReportadasTotal: Dec;
  readonly docentesSinReporte: number;
  readonly horasFrenteRequeridas: Dec;
  readonly horasNoDocentesRequeridas: Dec;
  readonly horasFrenteAsignadas: Dec;
  readonly horasNoDocentesAsignadas: Dec;
  readonly coberturaFrentePct: Dec | null;
  readonly coberturaNoDocentesPct: Dec | null;
  readonly sinCupoBase: number;
  readonly sinCupoAlto: number;
  readonly horasAsignadasSemana: Rango;
  readonly costoContratadoBase: Dec;
  readonly costoAsignado: Rango;
  readonly comisiones: readonly ComisionResultado[];
  readonly docentes: readonly DocenteResultado[];
  readonly materias: readonly MateriaResultado[];
  readonly violaciones: readonly Violacion[];
}

// ---- Contratos HTTP (solicitudes ya validadas) ----

export interface SolicitudEscenario {
  readonly institucion: string;
  readonly periodo: string;
  readonly nombre: string;
  readonly semanasDictado: number;
  readonly costoHoraReferencia: Dec;
  readonly incertidumbre: Dec | null;
}

export interface SolicitudDocente {
  readonly codigo: string;
  readonly horasContratadas: Dec;
  readonly horasReportadas: Dec | null;
}

export interface SolicitudComision {
  readonly materia: string;
  readonly comision: string;
  readonly cupoMaximo: number;
  readonly alumnosEsperados: number;
  readonly horasFrenteSemana: Dec;
  readonly horasNoDocentesSemana: Dec;
  readonly docenteCodigo: string | null;
}

export interface SolicitudAsignacion {
  readonly docenteCodigo: string | null;
}

export interface SolicitudRestriccion {
  readonly tipo: TipoRestriccion;
  readonly materia: string | null;
  readonly valor: Dec;
}

export interface EscenarioVista {
  readonly id: string;
  readonly institucion: string;
  readonly periodo: string;
  readonly nombre: string;
  readonly semanasDictado: number;
  readonly costoHoraReferencia: Dec;
  readonly incertidumbre: Dec;
  readonly version: number;
  readonly creadoEn: string;
}

export interface DocenteVista {
  readonly id: string;
  readonly codigo: string;
  readonly horasContratadas: Dec;
  readonly horasReportadas: Dec | null;
}

export interface ComisionVista {
  readonly id: string;
  readonly materia: string;
  readonly comision: string;
  readonly cupoMaximo: number;
  readonly alumnosEsperados: number;
  readonly horasFrenteSemana: Dec;
  readonly horasNoDocentesSemana: Dec;
  readonly docenteCodigo: string | null;
}

export interface RestriccionVista {
  readonly id: string;
  readonly tipo: TipoRestriccion;
  readonly materia: string | null;
  readonly valor: Dec;
}

export interface EscenarioDetalle {
  readonly escenario: EscenarioVista;
  readonly docentes: readonly DocenteVista[];
  readonly comisiones: readonly ComisionVista[];
  readonly restricciones: readonly RestriccionVista[];
}

/** Corrida persistida: version del escenario y hash de entradas permiten reproducirla. */
export interface CorridaVista {
  readonly id: string;
  readonly escenarioVersion: number;
  readonly hashEntradas: string;
  readonly horasContratadasTotal: Dec;
  readonly horasAsignadasSemana: Dec;
  readonly costoBase: Dec;
  readonly violaciones: number;
  readonly creadoEn: string;
}

export interface CorridaConResultado {
  readonly corrida: CorridaVista;
  readonly resultado: Resultado;
}
