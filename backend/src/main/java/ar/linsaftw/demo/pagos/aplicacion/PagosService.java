package ar.linsaftw.demo.pagos.aplicacion;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import ar.linsaftw.demo.pagos.PagosException;
import ar.linsaftw.demo.pagos.PagosFixture;
import ar.linsaftw.demo.pagos.dominio.DocumentoPago;
import ar.linsaftw.demo.pagos.dominio.EventoWebhook;
import ar.linsaftw.demo.pagos.dominio.OrdenPago;
import ar.linsaftw.demo.pagos.persistencia.PagosRepositorio;
import ar.linsaftw.demo.pagos.persistencia.PagosRepositorio.NuevaOrden;
import ar.linsaftw.demo.pagos.persistencia.PagosRepositorio.TotalMoneda;

/**
 * Reglas del sandbox de pago extranjero: idempotencia de ordenes, webhook idempotente con
 * verificacion de monto/moneda, asiento de partida doble al acreditar, documento verificable y conciliacion.
 */
@Service
public class PagosService {

	private static final Instant SEMBRADO_EN = Instant.parse("2027-01-01T00:00:00Z");

	private final PagosRepositorio repo;
	private final PagosFixture fixture;
	private final Clock clock;

	public PagosService(PagosRepositorio repo, PagosFixture fixture, Clock clock) {
		this.repo = repo;
		this.fixture = fixture;
		this.clock = clock;
	}

	public enum ResultadoWebhook {
		APLICADO,
		DUPLICADO,
		IGNORADO_ESTADO,
		RECHAZADO_MONTO,
		REFERENCIA_DESCONOCIDA,
		REQUIERE_REVISION
	}

	public record ResultadoCreacion(OrdenPago orden, boolean creada) {
	}

	public record ConciliacionResumen(
			LocalDate desde,
			LocalDate hasta,
			List<TotalMoneda> porMoneda,
			long asientosDesbalanceados,
			long acreditadasSinAsiento,
			Map<String, Long> eventosPorResultado) {

		public boolean cuadra() {
			return asientosDesbalanceados == 0
					&& acreditadasSinAsiento == 0
					&& porMoneda.stream().allMatch(t -> t.debe().compareTo(t.haber()) == 0);
		}
	}

	/**
	 * Crea la orden o devuelve la existente para la misma Idempotency-Key.
	 * Misma clave con otro cuerpo: PagosException IDEMPOTENCY_KEY_REUSED.
	 */
	@Transactional
	public ResultadoCreacion crearOrden(String pagadorRef, String idempotencyKey, String institucion,
			String concepto, BigDecimal monto, String moneda) {
		if (!fixture.monedas().contains(moneda)) {
			throw PagosException.monedaNoPermitida();
		}
		if (monto == null || monto.signum() <= 0 || monto.compareTo(fixture.montoMaximo()) > 0) {
			throw PagosException.montoFueraDeRango();
		}
		BigDecimal montoNormalizado = monto.setScale(2, RoundingMode.UNNECESSARY);
		String huella = DocumentoPago.sha256Hex(
				institucion + "|" + concepto + "|" + montoNormalizado.toPlainString() + "|" + moneda);

		UUID id = UUID.randomUUID();
		String referencia = "PAG-" + id.toString().replace("-", "").substring(0, 20).toUpperCase();
		Instant ahora = clock.instant().truncatedTo(ChronoUnit.SECONDS);
		boolean insertada = repo.insertarOrden(new NuevaOrden(id, pagadorRef, institucion, concepto,
				montoNormalizado, moneda, referencia, idempotencyKey, huella, ahora));
		if (insertada) {
			return new ResultadoCreacion(repo.buscarOrden(id).orElseThrow(), true);
		}
		OrdenPago previa = repo.buscarPorIdempotencia(pagadorRef, idempotencyKey).orElseThrow();
		if (!previa.huellaSolicitud().equals(huella)) {
			throw PagosException.idempotenciaReutilizada();
		}
		return new ResultadoCreacion(previa, false);
	}

	@Transactional(readOnly = true)
	public Optional<OrdenPago> obtenerOrden(UUID id) {
		return repo.buscarOrden(id);
	}

	/**
	 * Documento de la orden. Si ya fue emitido, regenera el texto y compara el hash guardado:
	 * una diferencia es error de integridad, no se devuelve el documento.
	 */
	@Transactional(readOnly = true)
	public DocumentoPago documento(OrdenPago orden) {
		Optional<Instant> acreditadoEn = repo.fechaAcreditacion(orden.id());
		DocumentoPago regenerado = DocumentoPago.construir(orden, acreditadoEn);
		Optional<String> guardado = repo.sha256DocumentoGuardado(orden.id());
		if (guardado.isPresent() && !guardado.get().equals(regenerado.sha256())) {
			throw PagosException.integridadDocumento();
		}
		return regenerado;
	}

	/**
	 * Procesa un evento autenticado del sandbox. Idempotente por event_id.
	 * Los resultados de negocio se devuelven sin lanzar excepcion, para que la transaccion confirme el registro del evento.
	 */
	@Transactional
	public ResultadoWebhook procesarWebhook(EventoWebhook evento, String payloadSha256) {
		Instant ahora = clock.instant().truncatedTo(ChronoUnit.SECONDS);
		if (!repo.insertarEvento(evento, payloadSha256, ahora)) {
			return ResultadoWebhook.DUPLICADO;
		}
		Optional<OrdenPago> encontrada = repo.bloquearPorReferencia(evento.referencia());
		if (encontrada.isEmpty()) {
			repo.resolverEvento(evento.eventId(), null, "REFERENCIA_DESCONOCIDA");
			return ResultadoWebhook.REFERENCIA_DESCONOCIDA;
		}
		OrdenPago orden = encontrada.get();
		boolean coincide = orden.monto().compareTo(evento.monto()) == 0 && orden.moneda().equals(evento.moneda());
		if (!coincide) {
			repo.resolverEvento(evento.eventId(), orden.id(), "RECHAZADO_MONTO");
			return ResultadoWebhook.RECHAZADO_MONTO;
		}

		if (EventoWebhook.PAGO_EXITOSO.equals(evento.tipo())) {
			return switch (orden.estado()) {
				case PENDIENTE -> {
					acreditar(orden, evento, ahora);
					yield ResultadoWebhook.APLICADO;
				}
				case ACREDITADA -> {
					repo.resolverEvento(evento.eventId(), orden.id(), "IGNORADO_ESTADO");
					yield ResultadoWebhook.IGNORADO_ESTADO;
				}
				case RECHAZADA -> {
					repo.resolverEvento(evento.eventId(), orden.id(), "REQUIERE_REVISION");
					yield ResultadoWebhook.REQUIERE_REVISION;
				}
			};
		}

		if (orden.estado() == OrdenPago.Estado.PENDIENTE) {
			repo.cambiarEstado(orden.id(), OrdenPago.Estado.RECHAZADA, ahora);
			repo.resolverEvento(evento.eventId(), orden.id(), "APLICADO");
			return ResultadoWebhook.APLICADO;
		}
		repo.resolverEvento(evento.eventId(), orden.id(), "IGNORADO_ESTADO");
		return ResultadoWebhook.IGNORADO_ESTADO;
	}

	private void acreditar(OrdenPago orden, EventoWebhook evento, Instant ahora) {
		repo.cambiarEstado(orden.id(), OrdenPago.Estado.ACREDITADA, ahora);
		repo.resolverEvento(evento.eventId(), orden.id(), "APLICADO");
		repo.insertarAsiento(UUID.randomUUID(), orden.id(), evento.eventId(),
				LocalDate.ofInstant(ahora, ZoneOffset.UTC), orden.moneda(), orden.monto(), ahora,
				fixture.cuentas().bancoPuente(), fixture.cuentas().ingresos());
		DocumentoPago doc = DocumentoPago.construir(orden.conEstado(OrdenPago.Estado.ACREDITADA), Optional.of(ahora));
		repo.insertarDocumento(orden.id(), doc.numero(), doc.sha256(), ahora);
	}

	/**
	 * Operaciones fixture del sandbox de la institucion de la sesion (lectura para administracion y analisis).
	 * El tenant sale de la sesion (acc_institucion.id), nunca del request. Sin codigo asociado: lista vacia.
	 */
	@Transactional(readOnly = true)
	public List<PagosRepositorio.OperacionSandbox> operacionesSandbox(long institucionSesion) {
		return repo.codigoInstitucion(institucionSesion)
				.map(repo::listarOperaciones)
				.orElse(List.of());
	}

	/** Asientos contables del sandbox de la institucion de la sesion (lectura para administracion y analisis). */
	@Transactional(readOnly = true)
	public List<PagosRepositorio.AsientoSandbox> asientosSandbox(long institucionSesion) {
		return repo.codigoInstitucion(institucionSesion)
				.map(repo::listarAsientos)
				.orElse(List.of());
	}

	@Transactional(readOnly = true)
	public ConciliacionResumen conciliacion(LocalDate desde, LocalDate hasta) {
		return new ConciliacionResumen(desde, hasta,
				repo.totalesPorMoneda(desde, hasta),
				repo.asientosDesbalanceados(),
				repo.acreditadasSinAsiento(),
				repo.eventosPorResultado());
	}

	/** Siembra idempotente de las ordenes demo del fixture (fecha fija para que el documento sea reproducible). */
	@Transactional
	public void sembrarDemo() {
		for (PagosFixture.OrdenDemo demo : fixture.ordenesDemo()) {
			String huella = DocumentoPago.sha256Hex(demo.institucionCodigo() + "|" + demo.concepto() + "|"
					+ demo.monto().setScale(2, RoundingMode.UNNECESSARY).toPlainString() + "|" + demo.moneda());
			repo.insertarOrden(new NuevaOrden(demo.id(), demo.pagadorRef(), demo.institucionCodigo(),
					demo.concepto(), demo.monto().setScale(2, RoundingMode.UNNECESSARY), demo.moneda(),
					demo.referencia(), "seed-" + demo.id(), huella, SEMBRADO_EN));
		}
	}
}
