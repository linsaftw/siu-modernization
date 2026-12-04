package ar.linsaftw.demo.pagos;

import org.springframework.http.HttpStatus;

/** Error de dominio del modulo pagos con codigo estable para el cliente. */
public class PagosException extends RuntimeException {

	private final HttpStatus status;
	private final String codigo;

	public PagosException(HttpStatus status, String codigo, String mensaje) {
		super(mensaje);
		this.status = status;
		this.codigo = codigo;
	}

	public HttpStatus getStatus() {
		return status;
	}

	public String getCodigo() {
		return codigo;
	}

	public static PagosException idempotenciaReutilizada() {
		return new PagosException(HttpStatus.UNPROCESSABLE_ENTITY, "IDEMPOTENCY_KEY_REUSED",
				"La Idempotency-Key ya se uso con otro cuerpo de solicitud");
	}

	public static PagosException monedaNoPermitida() {
		return new PagosException(HttpStatus.UNPROCESSABLE_ENTITY, "MONEDA_NO_PERMITIDA",
				"Moneda no habilitada en el sandbox");
	}

	public static PagosException montoFueraDeRango() {
		return new PagosException(HttpStatus.UNPROCESSABLE_ENTITY, "MONTO_FUERA_DE_RANGO",
				"El monto debe ser mayor a cero y no superar el tope del sandbox");
	}

	public static PagosException ordenNoEncontrada() {
		return new PagosException(HttpStatus.NOT_FOUND, "ORDEN_NO_ENCONTRADA", "Orden no encontrada");
	}

	public static PagosException integridadDocumento() {
		return new PagosException(HttpStatus.INTERNAL_SERVER_ERROR, "DOCUMENTO_INTEGRIDAD",
				"El documento regenerado no coincide con el hash guardado");
	}

	public static PagosException webhookNoConfigurado() {
		return new PagosException(HttpStatus.SERVICE_UNAVAILABLE, "WEBHOOK_NO_CONFIGURADO",
				"El webhook del sandbox no tiene secreto configurado");
	}

	public static PagosException firmaInvalida() {
		return new PagosException(HttpStatus.UNAUTHORIZED, "FIRMA_INVALIDA",
				"Firma o marca de tiempo del webhook invalida");
	}

	/** Sesion sin autoridad INSTITUCION_&lt;id&gt;: no es un error de payload, es falta de permiso sobre el tenant. */
	public static PagosException sinInstitucion() {
		return new PagosException(HttpStatus.FORBIDDEN, "INSTITUCION_AUSENTE",
				"La sesion no tiene institucion asociada.");
	}

	public static PagosException payloadInvalido(String detalle) {
		return new PagosException(HttpStatus.BAD_REQUEST, "PAYLOAD_INVALIDO", detalle);
	}
}
