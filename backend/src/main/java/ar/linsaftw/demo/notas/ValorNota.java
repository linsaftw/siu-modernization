package ar.linsaftw.demo.notas;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;

/**
 * Parseo y formato de notas con BigDecimal. Acepta coma (es-AR) o punto (en-US) como separador decimal;
 * no acepta separadores de miles, notacion cientifica ni mas decimales que la escala.
 */
public final class ValorNota {

	private static final Pattern FORMATO = Pattern.compile("^\\d{1,4}([.,]\\d{1,4})?$");

	private ValorNota() {
	}

	public static BigDecimal parsear(String crudo, EscalaNota escala) {
		if (crudo == null || crudo.isBlank()) {
			throw NotasException.de(HttpStatus.BAD_REQUEST, "NOTA_VACIA", "La nota no puede estar vacia.");
		}
		String limpio = crudo.trim();
		if (!FORMATO.matcher(limpio).matches()) {
			throw NotasException.de(HttpStatus.BAD_REQUEST, "NOTA_FORMATO",
					"Formato invalido: use digitos con coma o punto decimal, por ejemplo 7,5 o 7.50.");
		}
		BigDecimal valor = new BigDecimal(limpio.replace(',', '.'));
		if (valor.stripTrailingZeros().scale() > escala.getDecimales()) {
			throw NotasException.de(HttpStatus.BAD_REQUEST, "NOTA_DECIMALES",
					"La escala admite hasta " + escala.getDecimales() + " decimales.");
		}
		valor = valor.setScale(escala.getDecimales(), RoundingMode.UNNECESSARY);
		if (valor.compareTo(escala.getMinimo()) < 0 || valor.compareTo(escala.getMaximo()) > 0) {
			throw NotasException.de(HttpStatus.BAD_REQUEST, "NOTA_FUERA_DE_RANGO",
					"La nota debe estar entre " + formatear(escala.getMinimo(), escala.getDecimales(), false)
							+ " y " + formatear(escala.getMaximo(), escala.getDecimales(), false) + ".");
		}
		return valor;
	}

	/** Formatea con la cantidad de decimales de la escala; {@code coma=true} usa coma decimal. */
	public static String formatear(BigDecimal valor, int decimales, boolean coma) {
		String texto = valor.setScale(decimales, RoundingMode.UNNECESSARY).toPlainString();
		return coma ? texto.replace('.', ',') : texto;
	}
}
