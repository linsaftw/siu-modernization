package ar.linsaftw.demo.inscripcion;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Contenido determinista de un recibo. Se calcula una sola vez, se persiste junto con su SHA-256
 * y nunca se regenera con datos nuevos: lo que se lee es lo que se emitio.
 */
final class ReciboInscripcion {

	private ReciboInscripcion() {
	}

	static String contenido(String numeroRecibo, String tipo, String institucionId, String alumnoId, String ofertaId,
			UUID solicitudId, Instant eventoAt) {
		return "RECIBO DE INSCRIPCION (DEMO, DATOS SINTETICOS)\n"
				+ "numero: " + numeroRecibo + "\n"
				+ "tipo: " + tipo + "\n"
				+ "institucion: " + institucionId + "\n"
				+ "alumno: " + alumnoId + "\n"
				+ "oferta: " + ofertaId + "\n"
				+ "solicitud: " + solicitudId + "\n"
				+ "evento: " + DateTimeFormatter.ISO_INSTANT.format(eventoAt.truncatedTo(ChronoUnit.MICROS)) + "\n";
	}

	static String sha256Hex(String texto) {
		try {
			MessageDigest digest = MessageDigest.getInstance("SHA-256");
			return HexFormat.of().formatHex(digest.digest(texto.getBytes(StandardCharsets.UTF_8)));
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 no disponible en la JVM", e);
		}
	}

}
