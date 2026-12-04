package ar.linsaftw.demo.pagos.dominio;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Firma HMAC-SHA256 del webhook del sandbox.
 *
 * <p>Esquema: cabecera {@code X-Sandbox-Timestamp: <epoch segundos>} y
 * {@code X-Sandbox-Signature: v1=<hex>} donde hex = HMAC-SHA256(secreto, timestamp + "." + cuerpo crudo).
 * La ventana de tiempo evita replay (T-04); el event_id evita reproceso.
 */
public final class FirmaWebhookSandbox {

	public static final String PREFIJO = "v1=";
	private static final String ALGORITMO = "HmacSHA256";

	private FirmaWebhookSandbox() {
	}

	public static String firmar(String secreto, long timestamp, byte[] cuerpo) {
		return PREFIJO + HexFormat.of().formatHex(hmac(secreto, timestamp, cuerpo));
	}

	/**
	 * Verifica firma y ventana de tiempo. Comparacion en tiempo constante.
	 *
	 * @param ahora epoch segundos actual
	 */
	public static boolean verificar(String secreto, long timestamp, byte[] cuerpo, String firmaRecibida,
			long ahora, long toleranciaSegundos) {
		if (secreto == null || secreto.isBlank() || firmaRecibida == null || !firmaRecibida.startsWith(PREFIJO)) {
			return false;
		}
		if (Math.abs(ahora - timestamp) > toleranciaSegundos) {
			return false;
		}
		byte[] esperada = firmar(secreto, timestamp, cuerpo).getBytes(StandardCharsets.US_ASCII);
		byte[] recibida = firmaRecibida.getBytes(StandardCharsets.US_ASCII);
		return MessageDigest.isEqual(esperada, recibida);
	}

	private static byte[] hmac(String secreto, long timestamp, byte[] cuerpo) {
		try {
			Mac mac = Mac.getInstance(ALGORITMO);
			mac.init(new SecretKeySpec(secreto.getBytes(StandardCharsets.UTF_8), ALGORITMO));
			mac.update(Long.toString(timestamp).getBytes(StandardCharsets.US_ASCII));
			mac.update((byte) '.');
			return mac.doFinal(cuerpo);
		} catch (GeneralSecurityException e) {
			throw new IllegalStateException("HMAC-SHA256 no disponible en la JVM", e);
		}
	}
}
