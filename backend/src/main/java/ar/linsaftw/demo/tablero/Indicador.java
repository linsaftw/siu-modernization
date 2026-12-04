package ar.linsaftw.demo.tablero;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Indicadores del tablero W02. Cada indicador declara sus dimensiones, sus metricas
 * y la metrica que actua como poblacion para la supresion de grupos pequenos (k).
 */
public enum Indicador {

	OFERTA("oferta", List.of("materia"),
			List.of("comisiones", "cupo", "inscriptos", "ocupacion"),
			"inscriptos"),

	RETENCION("retencion", List.of("carrera", "cohorte", "periodo"),
			List.of("ingresantes", "retenidos", "tasa_retencion"),
			"ingresantes"),

	COBERTURA("cobertura", List.of("carrera"),
			List.of("comisiones", "docentes_requeridos", "docentes_asignados", "cobertura", "comisiones_sin_cobertura"),
			"docentes_requeridos"),

	DEDICACIONES("dedicaciones", List.of("dedicacion"),
			List.of("cargos", "horas_contratadas", "horas_reportadas", "ejecucion"),
			"cargos");

	private final String codigo;
	private final List<String> dimensiones;
	private final List<String> metricas;
	private final String poblacion;

	Indicador(String codigo, List<String> dimensiones, List<String> metricas, String poblacion) {
		this.codigo = codigo;
		this.dimensiones = dimensiones;
		this.metricas = metricas;
		this.poblacion = poblacion;
	}

	public String codigo() {
		return codigo;
	}

	public List<String> dimensiones() {
		return dimensiones;
	}

	public List<String> metricas() {
		return metricas;
	}

	/** Nombre de la metrica cuyo valor cuenta personas/cargos para aplicar k. */
	public String poblacion() {
		return poblacion;
	}

	public static Optional<Indicador> desde(String codigo) {
		if (codigo == null) {
			return Optional.empty();
		}
		String normalizado = codigo.toLowerCase(Locale.ROOT);
		for (Indicador indicador : values()) {
			if (indicador.codigo.equals(normalizado)) {
				return Optional.of(indicador);
			}
		}
		return Optional.empty();
	}
}
