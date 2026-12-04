/**
 * Dominio del modulo interop (port de interop/dominio/*.java). Solo datos sinteticos.
 * Orden de FUENTES = ordinal de FuenteOrigen.java (interviene en la semilla del adaptador sintetico).
 */

export const TIPOS_REGISTRO = [
  'ALUMNO',
  'OFERTA',
  'ACTIVIDAD',
  'CARGO',
  'MOVIMIENTO_FINANCIERO',
  'ENCUESTA_RESPUESTA',
] as const;
export type TipoRegistro = (typeof TIPOS_REGISTRO)[number];

export interface DefinicionTipo {
  readonly claveNatural: readonly string[];
  readonly camposRequeridos: readonly string[];
}

/** Clave natural (dedup) y campos requeridos (calidad). Requeridos = clave natural + adicionales, en ese orden. */
export const DEFINICION_TIPO: Readonly<Record<TipoRegistro, DefinicionTipo>> = {
  ALUMNO: { claveNatural: ['documento'], camposRequeridos: ['documento', 'anio_ingreso', 'calidad'] },
  OFERTA: { claveNatural: ['codigo_oferta'], camposRequeridos: ['codigo_oferta', 'carrera_codigo', 'cupo'] },
  ACTIVIDAD: {
    claveNatural: ['documento', 'codigo_oferta', 'tipo_actividad'],
    camposRequeridos: ['documento', 'codigo_oferta', 'tipo_actividad', 'resultado', 'fecha', 'nota'],
  },
  CARGO: { claveNatural: ['legajo', 'periodo_mes', 'concepto'], camposRequeridos: ['legajo', 'periodo_mes', 'concepto', 'horas'] },
  MOVIMIENTO_FINANCIERO: {
    claveNatural: ['legajo', 'periodo_mes', 'codigo_movimiento'],
    camposRequeridos: ['legajo', 'periodo_mes', 'codigo_movimiento', 'monto'],
  },
  ENCUESTA_RESPUESTA: {
    claveNatural: ['id_encuesta', 'id_respuesta'],
    camposRequeridos: ['id_encuesta', 'id_respuesta', 'pregunta_codigo', 'valor'],
  },
};

export const FUENTES = ['GUARANI', 'ARAUCANO', 'MAPUCHE', 'PILAGA', 'KOLLA'] as const;
export type FuenteOrigen = (typeof FUENTES)[number];

export const TIPOS_POR_FUENTE: Readonly<Record<FuenteOrigen, readonly TipoRegistro[]>> = {
  GUARANI: ['ALUMNO', 'OFERTA', 'ACTIVIDAD'],
  ARAUCANO: ['ALUMNO', 'ACTIVIDAD'],
  MAPUCHE: ['CARGO'],
  PILAGA: ['MOVIMIENTO_FINANCIERO'],
  KOLLA: ['ENCUESTA_RESPUESTA'],
};

export function fuenteAdmiteTipo(fuente: FuenteOrigen, tipo: TipoRegistro): boolean {
  return TIPOS_POR_FUENTE[fuente].includes(tipo);
}

export function esFuente(codigo: string): codigo is FuenteOrigen {
  return (FUENTES as readonly string[]).includes(codigo);
}

export function esTipo(codigo: string): codigo is TipoRegistro {
  return (TIPOS_REGISTRO as readonly string[]).includes(codigo);
}

export const ESTADOS_REGISTRO = ['PENDIENTE', 'ACEPTADO', 'DUPLICADO', 'QUARANTINE'] as const;
export type EstadoRegistro = (typeof ESTADOS_REGISTRO)[number];
