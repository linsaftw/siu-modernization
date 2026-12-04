package ar.linsaftw.demo.pagos.dominio;

import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Optional;

/**
 * Documento demo de una orden. El texto canonico se regenera desde la orden y el asiento,
 * y su SHA-256 se compara con el guardado (R-02). Sin valor fiscal.
 */
public record DocumentoPago(String numero, String estado, String texto, String sha256) {

	public static final String AVISO = "DOCUMENTO DEMO SINTETICO - SIN VALOR FISCAL";

	public static DocumentoPago construir(OrdenPago orden, Optional<Instant> acreditadoEn) {
		String numero = "DOC-" + orden.referencia();
		String texto = AVISO + "\n"
				+ "numero=" + numero + "\n"
				+ "orden=" + orden.id() + "\n"
				+ "referencia=" + orden.referencia() + "\n"
				+ "institucion=" + orden.institucionCodigo() + "\n"
				+ "concepto=" + orden.concepto() + "\n"
				+ "monto=" + orden.monto().setScale(2, RoundingMode.UNNECESSARY).toPlainString() + "\n"
				+ "moneda=" + orden.moneda() + "\n"
				+ "estado=" + orden.estado().name() + "\n"
				+ "acreditado_en=" + acreditadoEn.map(DateTimeFormatter.ISO_INSTANT::format).orElse("-") + "\n";
		return new DocumentoPago(numero, orden.estado().name(), texto, sha256Hex(texto));
	}

	public static String sha256Hex(String texto) {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256").digest(texto.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(digest);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 no disponible en la JVM", e);
		}
	}
}
