package ar.linsaftw.demo.interop.dominio;

import java.util.ArrayList;
import java.util.List;

/**
 * Tipos canonicos de registro del modulo interop. La clave natural define la
 * deduplicacion; los campos requeridos definen la validacion de calidad.
 */
public enum TipoRegistro {

	ALUMNO(List.of("documento"), List.of("anio_ingreso", "calidad")),
	OFERTA(List.of("codigo_oferta"), List.of("carrera_codigo", "cupo")),
	ACTIVIDAD(List.of("documento", "codigo_oferta", "tipo_actividad"), List.of("resultado", "fecha", "nota")),
	CARGO(List.of("legajo", "periodo_mes", "concepto"), List.of("horas")),
	MOVIMIENTO_FINANCIERO(List.of("legajo", "periodo_mes", "codigo_movimiento"), List.of("monto")),
	ENCUESTA_RESPUESTA(List.of("id_encuesta", "id_respuesta"), List.of("pregunta_codigo", "valor"));

	private final List<String> claveNatural;
	private final List<String> camposRequeridos;

	TipoRegistro(List<String> claveNatural, List<String> adicionales) {
		this.claveNatural = List.copyOf(claveNatural);
		List<String> todos = new ArrayList<>(claveNatural);
		todos.addAll(adicionales);
		this.camposRequeridos = List.copyOf(todos);
	}

	public List<String> claveNatural() {
		return claveNatural;
	}

	public List<String> camposRequeridos() {
		return camposRequeridos;
	}
}
