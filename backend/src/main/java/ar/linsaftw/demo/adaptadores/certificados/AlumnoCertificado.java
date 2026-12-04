package ar.linsaftw.demo.adaptadores.certificados;

/**
 * Respuesta de {@code GET /guarani/rest/v1|v2/alumnos/{alumno}/certificados/{certificado}}: esquema
 * {@code AlumnoCertificado} de guarani_v1.json y guarani_v2.json (unica propiedad {@code cumple_condiciones}).
 */
record AlumnoCertificado(boolean cumple_condiciones) {
}
