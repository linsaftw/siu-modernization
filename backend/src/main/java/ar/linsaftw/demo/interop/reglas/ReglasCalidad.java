package ar.linsaftw.demo.interop.reglas;

import ar.linsaftw.demo.interop.dominio.TipoRegistro;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Pattern;

/**
 * Reglas explicitas de calidad, clave canonica y huella de contenido del modulo interop.
 *
 * <p>Clave canonica: SHA-256 de tipo, institucion, periodo y valores normalizados de la clave natural.
 * Normalizacion: se quitan espacios, puntos y guiones de documento; el resto se recorta y pasa a mayusculas.
 *
 * <p>Huella de registro: SHA-256 del tipo y de los pares campo=valor ordenados por nombre.
 */
public final class ReglasCalidad {

	public static final Pattern DOCUMENTO = Pattern.compile("[0-9]{7,8}");
	public static final Pattern CODIGO = Pattern.compile("[A-Za-z0-9_.-]{1,32}");
	public static final Pattern PERIODO_MES = Pattern.compile("[0-9]{4}-(0[1-9]|1[0-2])");
	public static final Pattern FECHA = Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");
	public static final Pattern DECIMAL_2 = Pattern.compile("-?[0-9]{1,12}(\\.[0-9]{1,2})?");

	private static final Set<String> CALIDADES = Set.of("activo", "pasivo");
	private static final Set<String> RESULTADOS = Set.of("APROBADO", "DESAPROBADO", "AUSENTE");
	private static final Set<String> TIPOS_ACTIVIDAD = Set.of("PROMOCION", "FINAL", "REGULARIDAD");
	private static final Set<String> CONCEPTOS = Set.of("DEDICACION", "CARGO", "ACTIVIDAD_NO_DOCENTE");

	private ReglasCalidad() {
	}

	/** Devuelve el motivo de cuarentena del primer campo invalido, o vacio si el registro es valido. */
	public static Optional<String> validar(TipoRegistro tipo, Map<String, String> campos, int periodo) {
		for (String campo : tipo.camposRequeridos()) {
			String valor = campos.get(campo);
			if (valor == null || valor.isBlank()) {
				return Optional.of("CAMPO_REQUERIDO_FALTANTE:" + campo);
			}
			Optional<String> motivo = validarCampo(campo, valor, periodo);
			if (motivo.isPresent()) {
				return motivo;
			}
		}
		return Optional.empty();
	}

	static Optional<String> validarCampo(String campo, String valor, int periodo) {
		return switch (campo) {
			case "documento" -> cumple(DOCUMENTO.matcher(valor).matches(), campo);
			case "anio_ingreso" -> rangoEntero(campo, valor, 1900, periodo);
			case "calidad" -> cumple(CALIDADES.contains(valor), campo);
			case "cupo" -> rangoEntero(campo, valor, 0, 5000);
			case "resultado" -> cumple(RESULTADOS.contains(valor), campo);
			case "tipo_actividad" -> cumple(TIPOS_ACTIVIDAD.contains(valor), campo);
			case "fecha" -> fecha(campo, valor, periodo);
			case "nota" -> rangoDecimal(campo, valor, BigDecimal.ZERO, BigDecimal.TEN);
			case "periodo_mes" -> periodoMes(campo, valor, periodo);
			case "concepto" -> cumple(CONCEPTOS.contains(valor), campo);
			case "horas" -> rangoDecimal(campo, valor, BigDecimal.ZERO, BigDecimal.valueOf(744));
			case "monto" -> rangoDecimal(campo, valor, BigDecimal.valueOf(-1_000_000_000_000L), BigDecimal.valueOf(1_000_000_000_000L));
			case "valor" -> rangoEntero(campo, valor, 1, 5);
			case "pregunta_codigo", "legajo", "codigo_oferta", "carrera_codigo", "codigo_movimiento",
					"id_encuesta", "id_respuesta" -> cumple(CODIGO.matcher(valor).matches(), campo);
			default -> Optional.empty();
		};
	}

	private static Optional<String> cumple(boolean ok, String campo) {
		return ok ? Optional.empty() : Optional.of("FORMATO_INVALIDO:" + campo);
	}

	private static Optional<String> rangoEntero(String campo, String valor, int min, int max) {
		if (!valor.matches("[0-9]{1,9}")) {
			return Optional.of("FORMATO_INVALIDO:" + campo);
		}
		int n = Integer.parseInt(valor);
		return n < min || n > max ? Optional.of("VALOR_FUERA_DE_RANGO:" + campo) : Optional.empty();
	}

	private static Optional<String> rangoDecimal(String campo, String valor, BigDecimal min, BigDecimal max) {
		if (!DECIMAL_2.matcher(valor).matches()) {
			return Optional.of("FORMATO_INVALIDO:" + campo);
		}
		BigDecimal n = new BigDecimal(valor);
		return n.compareTo(min) < 0 || n.compareTo(max) > 0 ? Optional.of("VALOR_FUERA_DE_RANGO:" + campo) : Optional.empty();
	}

	private static Optional<String> fecha(String campo, String valor, int periodo) {
		if (!FECHA.matcher(valor).matches()) {
			return Optional.of("FORMATO_INVALIDO:" + campo);
		}
		try {
			int anio = LocalDate.parse(valor).getYear();
			return anio < periodo || anio > periodo + 1 ? Optional.of("VALOR_FUERA_DE_RANGO:" + campo) : Optional.empty();
		} catch (DateTimeParseException e) {
			return Optional.of("FORMATO_INVALIDO:" + campo);
		}
	}

	private static Optional<String> periodoMes(String campo, String valor, int periodo) {
		if (!PERIODO_MES.matcher(valor).matches()) {
			return Optional.of("FORMATO_INVALIDO:" + campo);
		}
		int anio = Integer.parseInt(valor.substring(0, 4));
		return anio < periodo || anio > periodo + 1 ? Optional.of("VALOR_FUERA_DE_RANGO:" + campo) : Optional.empty();
	}

	/** Clave canonica del registro dentro de su institucion y periodo. */
	public static String claveCanonica(TipoRegistro tipo, String institucion, int periodo, Map<String, String> campos) {
		StringBuilder sb = new StringBuilder(tipo.name()).append('|').append(institucion).append('|').append(periodo);
		for (String campo : tipo.claveNatural()) {
			sb.append('|').append(normalizarClave(campo, campos.get(campo)));
		}
		return sha256Hex(sb.toString());
	}

	static String normalizarClave(String campo, String valor) {
		String t = valor == null ? "" : valor.trim();
		if ("documento".equals(campo)) {
			t = t.replaceAll("[.\\s-]", "");
		}
		return t.toUpperCase(Locale.ROOT);
	}

	/** Huella del contenido del registro: tipo y pares campo=valor en orden alfabetico. */
	public static String hashRegistro(TipoRegistro tipo, Map<String, String> campos) {
		StringBuilder sb = new StringBuilder(tipo.name()).append('\u001D');
		for (Map.Entry<String, String> e : new TreeMap<>(campos).entrySet()) {
			sb.append(e.getKey()).append('\u001F').append(e.getValue()).append('\u001E');
		}
		return sha256Hex(sb.toString());
	}

	public static String sha256Hex(String texto) {
		try {
			MessageDigest md = MessageDigest.getInstance("SHA-256");
			return HexFormat.of().formatHex(md.digest(texto.getBytes(StandardCharsets.UTF_8)));
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 no disponible", e);
		}
	}
}
