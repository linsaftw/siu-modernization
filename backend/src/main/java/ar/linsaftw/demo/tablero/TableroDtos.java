package ar.linsaftw.demo.tablero;

import java.util.List;
import java.util.Map;

/** Tipos de transporte y de paso del tablero. */
final class TableroDtos {

	private TableroDtos() {
	}

	/** Filtros de consulta. Los campos no aplicables a un indicador quedan nulos. */
	record Filtros(String institucion, String periodo, String carrera, String turno, String cohorte) {
	}

	/** Grupo agregado antes de aplicar supresion. La poblacion no se expone. */
	record Crudo(Map<String, Object> dimensiones, long poblacion, Map<String, Object> metricas) {
	}

	/** Grupo publicable. Si suprimido es true, las metricas van nulas. */
	record Fila(Map<String, Object> dimensiones, Map<String, Object> metricas, boolean suprimido) {
	}

	/** Respuesta JSON de un indicador. */
	record Respuesta(String indicador, String institucion, String periodo, int k,
			List<String> dimensiones, List<String> metricas, List<Fila> filas) {
	}

	/**
	 * Grupo de GET /tablero/agregados. Si suprimido es true (poblacion menor que k), poblacion y retenidos
	 * van nulos: el servidor no publica cifras de grupos pequenos.
	 */
	record FilaAgregada(String grupo, Long poblacion, Long retenidos, boolean suprimido) {
	}

	record AgregadosRespuesta(List<FilaAgregada> filas) {
	}

	/** Campo del diccionario de datos. */
	record Campo(String indicador, String nombre, String tipo, String unidad, String definicion) {
	}

	/** Diccionario completo y reglas de publicacion. */
	record Diccionario(int kMinimoNormativo, int kActual, String reglaSupresion, List<Campo> campos) {
	}
}
