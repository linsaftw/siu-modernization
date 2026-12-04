package ar.linsaftw.demo.pagos.dominio;

import java.math.BigDecimal;
import java.util.Set;
import java.util.regex.Pattern;

/** Evento entrante del proveedor sandbox, ya autenticado por firma. */
public record EventoWebhook(String eventId, String tipo, String referencia, BigDecimal monto, String moneda) {

	public static final String PAGO_EXITOSO = "payment.succeeded";
	public static final String PAGO_FALLIDO = "payment.failed";

	private static final Set<String> TIPOS = Set.of(PAGO_EXITOSO, PAGO_FALLIDO);
	private static final Pattern EVENT_ID = Pattern.compile("^[A-Za-z0-9._:-]{8,64}$");
	private static final Pattern REFERENCIA = Pattern.compile("^PAG-[A-Z0-9]{8,32}$");
	private static final Pattern MONEDA = Pattern.compile("^[A-Z]{3}$");

	/** Devuelve null si el evento es valido, o el motivo del rechazo. */
	public String errorDeValidacion() {
		if (eventId == null || !EVENT_ID.matcher(eventId).matches()) {
			return "event_id invalido";
		}
		if (tipo == null || !TIPOS.contains(tipo)) {
			return "tipo de evento no soportado";
		}
		if (referencia == null || !REFERENCIA.matcher(referencia).matches()) {
			return "referencia invalida";
		}
		if (monto == null || monto.signum() <= 0 || monto.scale() > 2) {
			return "monto invalido";
		}
		if (moneda == null || !MONEDA.matcher(moneda).matches()) {
			return "moneda invalida";
		}
		return null;
	}
}
