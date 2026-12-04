package ar.linsaftw.demo.notas;

import java.util.List;
import java.util.stream.Collectors;

/**
 * CSV de acta. Con coma decimal el separador de columnas es ';' (convencion de planillas es-AR).
 * Celdas que empiezan con = + - @ tab o CR se prefijan con apostrofe (T-06: inyeccion de formulas).
 */
public final class ExportadorCsv {

	private ExportadorCsv() {
	}

	public static String generar(List<String> encabezado, List<List<String>> filas, boolean decimalComa) {
		char separador = decimalComa ? ';' : ',';
		StringBuilder salida = new StringBuilder();
		salida.append(linea(encabezado, separador)).append("\r\n");
		for (List<String> fila : filas) {
			salida.append(linea(fila, separador)).append("\r\n");
		}
		return salida.toString();
	}

	static String linea(List<String> celdas, char separador) {
		return celdas.stream()
				.map(celda -> celda(celda, separador))
				.collect(Collectors.joining(String.valueOf(separador)));
	}

	static String celda(String valor, char separador) {
		String segura = escaparFormula(valor == null ? "" : valor);
		boolean requiereComillas = segura.indexOf(separador) >= 0 || segura.indexOf('"') >= 0
				|| segura.indexOf('\n') >= 0 || segura.indexOf('\r') >= 0;
		if (!requiereComillas) {
			return segura;
		}
		return '"' + segura.replace("\"", "\"\"") + '"';
	}

	static String escaparFormula(String valor) {
		if (!valor.isEmpty() && "=+-@\t\r".indexOf(valor.charAt(0)) >= 0) {
			return "'" + valor;
		}
		return valor;
	}
}
