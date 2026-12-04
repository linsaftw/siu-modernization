package ar.linsaftw.demo.tablero;

import ar.linsaftw.demo.tablero.TableroDtos.Crudo;
import ar.linsaftw.demo.tablero.TableroDtos.Fila;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Supresion primaria de grupos pequenos. Un grupo cuya poblacion es menor que k no publica
 * ninguna metrica: se devuelve con suprimido=true y valores nulos. Las dimensiones se mantienen
 * para que el consumidor sepa que grupo existe sin conocer su tamano.
 */
final class Supresion {

	private Supresion() {
	}

	static Fila aplicar(Crudo crudo, int k, List<String> metricas) {
		if (crudo.poblacion() < k) {
			Map<String, Object> nulas = new LinkedHashMap<>();
			for (String metrica : metricas) {
				nulas.put(metrica, null);
			}
			return new Fila(crudo.dimensiones(), nulas, true);
		}
		return new Fila(crudo.dimensiones(), crudo.metricas(), false);
	}
}
