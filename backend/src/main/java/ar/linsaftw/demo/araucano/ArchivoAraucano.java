package ar.linsaftw.demo.araucano;

import java.util.List;

/**
 * Archivos A01 del SIU-Araucano (0, 1, 2, 3, 13) segun docs/inventory/contratos-api.md seccion 6.
 * Las columnas son PROVISIONALES: el layout publicado (separador, orden, longitud, encoding) no es publico.
 * Ver docs/swarm/araucano-requests.md, gap G1.
 */
enum ArchivoAraucano {
	ALUMNOS(0, "Alumnos", List.of("alumno_id", "anio_ingreso", "calidad")),
	OFERTA(1, "Oferta academica", List.of("alumno_id", "codigo_titulo", "anio_ingreso", "fecha_egreso",
			"forma_ingreso", "unidad_academica", "dependencia_ingreso", "dependencia_egreso")),
	ACTIVIDADES(2, "Actividades aprobadas o desaprobadas", List.of("alumno_id", "tipo", "fecha", "codigo_actividad")),
	REGULARIDADES(3, "Actividades regularizadas", List.of("alumno_id", "tipo", "anio_cursada", "dependencia_cursada")),
	MOVILIDAD(13, "Estudiantes internacionales de movilidad", List.of("alumno_id", "tipo"));

	final int numero;
	final String nombre;
	final List<String> columnas;

	ArchivoAraucano(int numero, String nombre, List<String> columnas) {
		this.numero = numero;
		this.nombre = nombre;
		this.columnas = columnas;
	}

	static ArchivoAraucano de(int numero) {
		for (ArchivoAraucano a : values()) {
			if (a.numero == numero) {
				return a;
			}
		}
		throw AraucanoException.solicitud("ARAU-400-ARCHIVO",
				"Archivo " + numero + " no soportado por A01",
				"Usar los archivos 0, 1, 2, 3 o 13.");
	}
}
