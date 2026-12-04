/**
 * Diccionario de datos del tablero (port de TableroDiccionario.java). Mismo texto y orden.
 */
import { K_MINIMO_NORMATIVO } from './supresion.js';

export interface Campo {
  readonly indicador: string;
  readonly nombre: string;
  readonly tipo: string;
  readonly unidad: string;
  readonly definicion: string;
}

/** Texto identico al de TableroDiccionario.java (contrato). Las reglas complementarias se documentan en docs/node/test-map-tablero.md. */
export const REGLA_SUPRESION =
  'Un grupo con poblacion menor que k no publica metricas: suprimido=true y valores nulos. ' +
  'La poblacion es ingresantes, inscriptos, docentes requeridos o cargos segun indicador.';

const CAMPOS: readonly Campo[] = [
  { indicador: 'oferta', nombre: 'materia', tipo: 'texto', unidad: 'codigo', definicion: 'Codigo de materia dentro de la institucion y periodo.' },
  { indicador: 'oferta', nombre: 'comisiones', tipo: 'entero', unidad: 'unidades', definicion: 'Cantidad de comisiones ofrecidas de la materia.' },
  { indicador: 'oferta', nombre: 'cupo', tipo: 'entero', unidad: 'lugares', definicion: 'Suma de cupos de las comisiones.' },
  { indicador: 'oferta', nombre: 'inscriptos', tipo: 'entero', unidad: 'personas', definicion: 'Suma de inscriptos en las comisiones. Es la poblacion de supresion.' },
  { indicador: 'oferta', nombre: 'ocupacion', tipo: 'decimal[4]', unidad: 'proporcion', definicion: 'inscriptos / cupo. Nulo si cupo es 0.' },
  { indicador: 'retencion', nombre: 'carrera', tipo: 'texto', unidad: 'codigo', definicion: 'Codigo de carrera.' },
  { indicador: 'retencion', nombre: 'cohorte', tipo: 'texto', unidad: 'periodo', definicion: 'Periodo de ingreso de la cohorte (formato AAAA-N).' },
  { indicador: 'retencion', nombre: 'periodo', tipo: 'texto', unidad: 'periodo', definicion: 'Periodo observado en el que se mide la reinscripcion (formato AAAA-N).' },
  { indicador: 'retencion', nombre: 'ingresantes', tipo: 'entero', unidad: 'personas', definicion: 'Ingresantes de la cohorte. Es la poblacion de supresion.' },
  { indicador: 'retencion', nombre: 'retenidos', tipo: 'entero', unidad: 'personas', definicion: 'Ingresantes de la cohorte reinscriptos en el periodo observado.' },
  { indicador: 'retencion', nombre: 'tasa_retencion', tipo: 'decimal[4]', unidad: 'proporcion', definicion: 'retenidos / ingresantes.' },
  { indicador: 'cobertura', nombre: 'carrera', tipo: 'texto', unidad: 'codigo', definicion: 'Codigo de carrera.' },
  { indicador: 'cobertura', nombre: 'comisiones', tipo: 'entero', unidad: 'unidades', definicion: 'Cantidad de comisiones de la carrera en el periodo.' },
  { indicador: 'cobertura', nombre: 'docentes_requeridos', tipo: 'entero', unidad: 'puestos', definicion: 'Suma de puestos docentes requeridos por las comisiones. Es la poblacion de supresion.' },
  { indicador: 'cobertura', nombre: 'docentes_asignados', tipo: 'entero', unidad: 'puestos', definicion: 'Suma de puestos docentes asignados.' },
  { indicador: 'cobertura', nombre: 'cobertura', tipo: 'decimal[4]', unidad: 'proporcion', definicion: 'docentes_asignados / docentes_requeridos. Nulo si requeridos es 0.' },
  { indicador: 'cobertura', nombre: 'comisiones_sin_cobertura', tipo: 'entero', unidad: 'unidades', definicion: 'Comisiones con menos docentes asignados que requeridos.' },
  { indicador: 'dedicaciones', nombre: 'dedicacion', tipo: 'texto', unidad: 'categoria', definicion: 'EXCLUSIVA, SEMIEXCLUSIVA o SIMPLE.' },
  { indicador: 'dedicaciones', nombre: 'cargos', tipo: 'entero', unidad: 'cargos', definicion: 'Cantidad de cargos de la categoria. Es la poblacion de supresion.' },
  { indicador: 'dedicaciones', nombre: 'horas_contratadas', tipo: 'decimal[2]', unidad: 'horas/semana', definicion: 'Horas contratadas agregadas de la categoria.' },
  { indicador: 'dedicaciones', nombre: 'horas_reportadas', tipo: 'decimal[2]', unidad: 'horas/semana', definicion: 'Horas de actividad reportadas agregadas de la categoria.' },
  { indicador: 'dedicaciones', nombre: 'ejecucion', tipo: 'decimal[4]', unidad: 'proporcion', definicion: 'horas_reportadas / horas_contratadas. Nulo si contratadas es 0.' },
];

export interface Diccionario {
  readonly kMinimoNormativo: number;
  readonly kActual: number;
  readonly reglaSupresion: string;
  readonly campos: readonly Campo[];
}

export function diccionarioCompleto(kActual: number): Diccionario {
  return { kMinimoNormativo: K_MINIMO_NORMATIVO, kActual, reglaSupresion: REGLA_SUPRESION, campos: CAMPOS };
}

export function camposDe(indicador: string): Campo[] {
  return CAMPOS.filter((campo) => campo.indicador === indicador);
}
