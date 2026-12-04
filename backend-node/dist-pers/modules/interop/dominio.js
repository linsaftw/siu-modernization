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
];
/** Clave natural (dedup) y campos requeridos (calidad). Requeridos = clave natural + adicionales, en ese orden. */
export const DEFINICION_TIPO = {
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
export const FUENTES = ['GUARANI', 'ARAUCANO', 'MAPUCHE', 'PILAGA', 'KOLLA'];
export const TIPOS_POR_FUENTE = {
    GUARANI: ['ALUMNO', 'OFERTA', 'ACTIVIDAD'],
    ARAUCANO: ['ALUMNO', 'ACTIVIDAD'],
    MAPUCHE: ['CARGO'],
    PILAGA: ['MOVIMIENTO_FINANCIERO'],
    KOLLA: ['ENCUESTA_RESPUESTA'],
};
export function fuenteAdmiteTipo(fuente, tipo) {
    return TIPOS_POR_FUENTE[fuente].includes(tipo);
}
export function esFuente(codigo) {
    return FUENTES.includes(codigo);
}
export function esTipo(codigo) {
    return TIPOS_REGISTRO.includes(codigo);
}
export const ESTADOS_REGISTRO = ['PENDIENTE', 'ACEPTADO', 'DUPLICADO', 'QUARANTINE'];
//# sourceMappingURL=dominio.js.map