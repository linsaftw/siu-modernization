package ar.linsaftw.demo.pagos.api;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import ar.linsaftw.demo.pagos.PagosException;
import ar.linsaftw.demo.pagos.PagosProperties;
import ar.linsaftw.demo.pagos.aplicacion.PagosService;
import ar.linsaftw.demo.pagos.aplicacion.PagosService.ResultadoWebhook;
import ar.linsaftw.demo.pagos.dominio.EventoWebhook;
import ar.linsaftw.demo.pagos.dominio.FirmaWebhookSandbox;
import ar.linsaftw.demo.pagos.dominio.DocumentoPago;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

/**
 * Webhook entrante del sandbox. Sin sesion: la autenticidad es la firma HMAC sobre el cuerpo crudo.
 * Se verifica la firma antes de tocar la base (S-04, E-06).
 */
@RestController
@RequestMapping(path = "/api/demo/v1/pagos/webhooks", produces = MediaType.APPLICATION_JSON_VALUE)
class PagosWebhookController {

	static final String CABECERA_TIMESTAMP = "X-Sandbox-Timestamp";
	static final String CABECERA_FIRMA = "X-Sandbox-Signature";

	private final PagosProperties properties;
	private final PagosService servicio;
	private final ObjectMapper mapper;
	private final Clock clock;

	PagosWebhookController(PagosProperties properties, PagosService servicio, ObjectMapper mapper, Clock clock) {
		this.properties = properties;
		this.servicio = servicio;
		this.mapper = mapper;
		this.clock = clock;
	}

	@PostMapping(path = "/sandbox", consumes = MediaType.APPLICATION_JSON_VALUE)
	ResponseEntity<Map<String, Object>> recibir(
			@RequestHeader(value = CABECERA_TIMESTAMP, required = false) String timestampTexto,
			@RequestHeader(value = CABECERA_FIRMA, required = false) String firma,
			@RequestBody byte[] cuerpo) {
		if (!properties.webhookHabilitado()) {
			throw PagosException.webhookNoConfigurado();
		}
		long timestamp;
		try {
			timestamp = Long.parseLong(timestampTexto);
		} catch (NumberFormatException e) {
			throw PagosException.firmaInvalida();
		}
		long ahora = clock.millis() / 1000;
		if (!FirmaWebhookSandbox.verificar(properties.webhookSecret(), timestamp, cuerpo, firma, ahora,
				properties.toleranciaSegundos())) {
			throw PagosException.firmaInvalida();
		}

		EventoWebhook evento;
		try {
			evento = mapper.readValue(cuerpo, EventoWebhook.class);
		} catch (JacksonException e) {
			throw PagosException.payloadInvalido("JSON del evento invalido");
		}
		String error = evento.errorDeValidacion();
		if (error != null) {
			throw PagosException.payloadInvalido(error);
		}
		String sha = DocumentoPago.sha256Hex(new String(cuerpo, StandardCharsets.UTF_8));
		ResultadoWebhook resultado = servicio.procesarWebhook(evento, sha);
		return ResponseEntity.status(estadoHttp(resultado))
				.body(Map.of("resultado", resultado.name(), "eventId", evento.eventId()));
	}

	private static HttpStatus estadoHttp(ResultadoWebhook r) {
		return switch (r) {
			case APLICADO, DUPLICADO, IGNORADO_ESTADO -> HttpStatus.OK;
			case RECHAZADO_MONTO -> HttpStatus.UNPROCESSABLE_ENTITY;
			case REFERENCIA_DESCONOCIDA -> HttpStatus.NOT_FOUND;
			case REQUIERE_REVISION -> HttpStatus.CONFLICT;
		};
	}
}
