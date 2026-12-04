package ar.linsaftw.demo.tablero;

import ar.linsaftw.demo.tablero.TableroDtos.Fila;
import ar.linsaftw.demo.tablero.TableroDtos.Respuesta;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/**
 * Serializa la respuesta agregada a CSV (RFC 4180). Los valores suprimidos quedan vacios y la
 * columna suprimido indica el motivo. Las celdas de texto que empiezan con = + - @ se neutralizan
 * para evitar inyeccion de formulas al abrir el archivo en una planilla.
 */
final class TableroCsv {

	private TableroCsv() {
	}

	static String generar(Respuesta respuesta) {
		StringBuilder csv = new StringBuilder();
		List<String> encabezado = new ArrayList<>(respuesta.dimensiones());
		encabezado.addAll(respuesta.metricas());
		encabezado.add("suprimido");
		fila(csv, encabezado);
		for (Fila f : respuesta.filas()) {
			List<Object> valores = new ArrayList<>();
			for (String dimension : respuesta.dimensiones()) {
				valores.add(f.dimensiones().get(dimension));
			}
			for (String metrica : respuesta.metricas()) {
				valores.add(f.metricas().get(metrica));
			}
			valores.add(f.suprimido());
			fila(csv, valores);
		}
		return csv.toString();
	}

	private static void fila(StringBuilder csv, List<?> valores) {
		for (int i = 0; i < valores.size(); i++) {
			if (i > 0) {
				csv.append(',');
			}
			csv.append(celda(valores.get(i)));
		}
		csv.append("\r\n");
	}

	static String celda(Object valor) {
		if (valor == null) {
			return "";
		}
		String texto;
		if (valor instanceof BigDecimal bd) {
			texto = bd.toPlainString();
		} else if (valor instanceof String s) {
			texto = s.isEmpty() || "=+-@".indexOf(s.charAt(0)) < 0 ? s : "'" + s;
		} else {
			texto = String.valueOf(valor);
		}
		if (texto.contains(",") || texto.contains("\"") || texto.contains("\n") || texto.contains("\r")) {
			return "\"" + texto.replace("\"", "\"\"") + "\"";
		}
		return texto;
	}
}
