package ar.linsaftw.demo.pagos.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import ar.linsaftw.demo.pagos.PagosException;
import ar.linsaftw.demo.pagos.aplicacion.PagosService;
import ar.linsaftw.demo.pagos.dominio.DocumentoPago;
import ar.linsaftw.demo.pagos.dominio.OrdenPago;
import ar.linsaftw.demo.pagos.persistencia.PagosRepositorio.TotalMoneda;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * API demo de pagos bajo /api/demo/v1/pagos. Montos como texto decimal exacto ("120.50").
 * Reglas de acceso en servidor: el alumno ve solo sus ordenes; administrador y analista ven todas.
 */
@RestController
@RequestMapping(path = "/api/demo/v1/pagos", produces = MediaType.APPLICATION_JSON_VALUE)
class PagosController {

	static final String ROL_ADMIN = "ROLE_ADMIN";
	static final String ROL_ANALISTA = "ROLE_ANALISTA";
	private static final Pattern IDEMPOTENCY_KEY = Pattern.compile("^[A-Za-z0-9._:-]{8,64}$");

	private final PagosService servicio;

	PagosController(PagosService servicio) {
		this.servicio = servicio;
	}

	public record SolicitudOrden(
			@NotBlank @Size(max = 16) String institucion,
			@NotBlank @Size(max = 200) String concepto,
			@NotNull @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal monto,
			@NotBlank @Size(min = 3, max = 3) String moneda) {
	}

	public record OrdenRespuesta(
			UUID id,
			String referencia,
			String estado,
			String institucion,
			String concepto,
			String monto,
			String moneda,
			Instant creadoEn,
			Instant actualizadoEn,
			String checkoutSandbox) {

		static OrdenRespuesta de(OrdenPago o) {
			return new OrdenRespuesta(o.id(), o.referencia(), o.estado().name(), o.institucionCodigo(),
					o.concepto(), o.monto().toPlainString(), o.moneda(), o.creadoEn(), o.actualizadoEn(),
					"sandbox://pagos/checkout/" + o.referencia());
		}
	}

	public record DocumentoRespuesta(String numero, String tipo, String aviso, String estado, String texto,
			String sha256) {
	}

	public record ConciliacionRespuesta(
			LocalDate desde,
			LocalDate hasta,
			boolean cuadra,
			List<TotalMoneda> porMoneda,
			long asientosDesbalanceados,
			long acreditadasSinAsiento,
			Map<String, Long> eventosPorResultado) {
	}

	@PostMapping(path = "/ordenes", consumes = MediaType.APPLICATION_JSON_VALUE)
	ResponseEntity<OrdenRespuesta> crearOrden(
			Authentication auth,
			@RequestHeader("Idempotency-Key") String idempotencyKey,
			@Valid @RequestBody SolicitudOrden solicitud) {
		if (!IDEMPOTENCY_KEY.matcher(idempotencyKey).matches()) {
			throw PagosException.payloadInvalido("Idempotency-Key invalida (8 a 64 caracteres: A-Z a-z 0-9 . _ : -)");
		}
		PagosService.ResultadoCreacion r = servicio.crearOrden(auth.getName(), idempotencyKey,
				solicitud.institucion(), solicitud.concepto(), solicitud.monto(), solicitud.moneda());
		HttpStatus estado = r.creada() ? HttpStatus.CREATED : HttpStatus.OK;
		return ResponseEntity.status(estado).body(OrdenRespuesta.de(r.orden()));
	}

	@GetMapping("/ordenes/{id}")
	ResponseEntity<OrdenRespuesta> obtenerOrden(Authentication auth, @PathVariable UUID id) {
		return servicio.obtenerOrden(id)
				.filter(o -> puedeVer(auth, o))
				.map(o -> ResponseEntity.ok(OrdenRespuesta.de(o)))
				.orElseThrow(PagosException::ordenNoEncontrada);
	}

	@GetMapping("/ordenes/{id}/documento")
	ResponseEntity<DocumentoRespuesta> documento(Authentication auth, @PathVariable UUID id) {
		OrdenPago orden = servicio.obtenerOrden(id)
				.filter(o -> puedeVer(auth, o))
				.orElseThrow(PagosException::ordenNoEncontrada);
		DocumentoPago doc = servicio.documento(orden);
		String tipo = orden.estado() == OrdenPago.Estado.ACREDITADA ? "CONFIRMACION" : "ESTADO";
		return ResponseEntity.ok(new DocumentoRespuesta(doc.numero(), tipo, DocumentoPago.AVISO,
				doc.estado(), doc.texto(), doc.sha256()));
	}

	@GetMapping("/conciliacion")
	ResponseEntity<ConciliacionRespuesta> conciliacion(
			Authentication auth,
			@RequestParam LocalDate desde,
			@RequestParam LocalDate hasta) {
		if (!tieneRol(auth, ROL_ADMIN) && !tieneRol(auth, ROL_ANALISTA)) {
			return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
		}
		if (desde.isAfter(hasta)) {
			throw PagosException.payloadInvalido("desde no puede ser posterior a hasta");
		}
		PagosService.ConciliacionResumen r = servicio.conciliacion(desde, hasta);
		return ResponseEntity.ok(new ConciliacionRespuesta(r.desde(), r.hasta(), r.cuadra(), r.porMoneda(),
				r.asientosDesbalanceados(), r.acreditadasSinAsiento(), r.eventosPorResultado()));
	}

	public record OperacionSandboxDto(UUID id, String referencia, long montoCentavos, String moneda, String estado) {
	}

	public record OperacionesSandboxRespuesta(List<OperacionSandboxDto> operaciones) {
	}

	public record AsientoSandboxDto(String referencia, long montoCentavos) {
	}

	public record AsientosSandboxRespuesta(List<AsientoSandboxDto> asientos) {
	}

	/** Operaciones fixture del sandbox. Montos en centavos enteros; estado en minusculas para la UI. */
	@GetMapping("/sandbox/operaciones")
	ResponseEntity<OperacionesSandboxRespuesta> operacionesSandbox(Authentication auth) {
		if (!puedeAdministrar(auth)) {
			return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
		}
		List<OperacionSandboxDto> operaciones = servicio.operacionesSandbox(institucionDeSesion(auth)).stream()
				.map(o -> new OperacionSandboxDto(o.id(), o.referencia(), aCentavos(o.monto()), o.moneda(),
						estadoUi(o.estado())))
				.toList();
		return ResponseEntity.ok(new OperacionesSandboxRespuesta(operaciones));
	}

	/** Asientos contables fixture del sandbox (referencia de la orden y monto en centavos). */
	@GetMapping("/sandbox/asientos")
	ResponseEntity<AsientosSandboxRespuesta> asientosSandbox(Authentication auth) {
		if (!puedeAdministrar(auth)) {
			return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
		}
		List<AsientoSandboxDto> asientos = servicio.asientosSandbox(institucionDeSesion(auth)).stream()
				.map(a -> new AsientoSandboxDto(a.referencia(), aCentavos(a.monto())))
				.toList();
		return ResponseEntity.ok(new AsientosSandboxRespuesta(asientos));
	}

	private static boolean puedeAdministrar(Authentication auth) {
		return tieneRol(auth, ROL_ADMIN) || tieneRol(auth, ROL_ANALISTA);
	}

	private static long aCentavos(BigDecimal monto) {
		return monto.movePointRight(2).longValueExact();
	}

	private static String estadoUi(String estado) {
		return switch (estado) {
			case "ACREDITADA" -> "confirmado";
			case "RECHAZADA" -> "rechazado";
			default -> "pendiente";
		};
	}

	private static boolean puedeVer(Authentication auth, OrdenPago orden) {
		return orden.pagadorRef().equals(auth.getName()) || tieneRol(auth, ROL_ADMIN) || tieneRol(auth, ROL_ANALISTA);
	}

	/** Tenant de la sesion: autoridad INSTITUCION_&lt;id&gt; (acc_institucion.id). Sin ella no hay datos. */
	private static long institucionDeSesion(Authentication auth) {
		return auth.getAuthorities().stream()
				.map(a -> a.getAuthority())
				.filter(v -> v.startsWith("INSTITUCION_"))
				.findFirst()
				.map(v -> Long.parseLong(v.substring("INSTITUCION_".length())))
				.orElseThrow(() -> PagosException.payloadInvalido("La sesion no tiene institucion asociada."));
	}

	private static boolean tieneRol(Authentication auth, String rol) {
		return auth.getAuthorities().stream().anyMatch(a -> rol.equals(a.getAuthority()));
	}
}
