package ar.linsaftw.demo.pagos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import ar.linsaftw.demo.pagos.aplicacion.PagosService;
import ar.linsaftw.demo.pagos.dominio.FirmaWebhookSandbox;
import tools.jackson.databind.ObjectMapper;

/**
 * Pruebas de integracion del sandbox de pagos contra PostgreSQL 17 real (Testcontainers, sin H2).
 * Datos 100% sinteticos.
 */
@SpringBootTest(properties = {
		"demo.pagos.webhook-secret=" + PagosIntegracionTest.SECRETO,
		"demo.pagos.seed-enabled=true"
})
@AutoConfigureMockMvc
@Testcontainers
class PagosIntegracionTest {

	static final String SECRETO = "secreto-sintetico-solo-tests-2027";
	static final String ALUMNO = "alumno-test-01";
	static final String OTRO_ALUMNO = "alumno-test-02";
	static final String ADMIN = "admin-test-01";
	static final String RUTA_API = "/api/demo/v1/pagos";

	@Container
	@ServiceConnection
	static PostgreSQLContainer postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	@Autowired
	MockMvc mvc;

	@Autowired
	ObjectMapper json;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	PagosService servicio;

	@Test
	void crearOrdenEsIdempotenteYRechazaReusoDeLaClave() throws Exception {
		String key = "idem-" + UUID.randomUUID().toString().substring(0, 12);
		String cuerpo = orden("UNIV-DEMO-A", "Curso internacional sintetico", "45.50", "USD");

		MvcResult primera = crearOrden(ALUMNO, key, cuerpo).andExpect(status().isCreated())
				.andExpect(jsonPath("$.estado").value("PENDIENTE"))
				.andExpect(jsonPath("$.monto").value("45.50"))
				.andReturn();
		String id = (String) leer(primera).get("id");

		crearOrden(ALUMNO, key, cuerpo).andExpect(status().isOk())
				.andExpect(jsonPath("$.id").value(id));

		crearOrden(ALUMNO, key, orden("UNIV-DEMO-A", "Curso internacional sintetico", "46.00", "USD"))
				.andExpect(status().isUnprocessableEntity())
				.andExpect(jsonPath("$.codigo").value("IDEMPOTENCY_KEY_REUSED"));

		Long filas = jdbc.sql("SELECT COUNT(*) FROM pago_orden WHERE pagador_ref = :p AND idempotency_key = :k")
				.param("p", ALUMNO).param("k", key).query(Long.class).single();
		assertThat(filas).isEqualTo(1L);
	}

	@Test
	void crearOrdenRechazaMonedaNoPermitidaYMontoFueraDeRango() throws Exception {
		crearOrden(ALUMNO, "moneda-" + UUID.randomUUID(), orden("UNIV-DEMO-A", "x", "10.00", "ARS"))
				.andExpect(status().isUnprocessableEntity())
				.andExpect(jsonPath("$.codigo").value("MONEDA_NO_PERMITIDA"));

		crearOrden(ALUMNO, "monto-" + UUID.randomUUID(), orden("UNIV-DEMO-A", "x", "5000.01", "USD"))
				.andExpect(status().isUnprocessableEntity())
				.andExpect(jsonPath("$.codigo").value("MONTO_FUERA_DE_RANGO"));

		crearOrden(ALUMNO, "cero-" + UUID.randomUUID(), orden("UNIV-DEMO-A", "x", "0.00", "USD"))
				.andExpect(status().isBadRequest());
	}

	@Test
	void webhookConFirmaInvalidaNoEscribeNada() throws Exception {
		String ref = crearOrdenPendiente(ALUMNO, "45.00", "USD");
		String eventId = "evt-firma-" + UUID.randomUUID();
		String cuerpo = evento(eventId, "payment.succeeded", ref, "45.00", "USD");
		long ts = Instant.now().getEpochSecond();

		webhook(cuerpo, ts, "v1=0000000000000000000000000000000000000000000000000000000000000000")
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.codigo").value("FIRMA_INVALIDA"));

		assertThat(contarEventos(eventId)).isZero();
		assertThat(estadoOrden(ref)).isEqualTo("PENDIENTE");
	}

	@Test
	void webhookFueraDeVentanaDeTiempoEsRechazado() throws Exception {
		String ref = crearOrdenPendiente(ALUMNO, "20.00", "USD");
		String eventId = "evt-vieja-" + UUID.randomUUID();
		String cuerpo = evento(eventId, "payment.succeeded", ref, "20.00", "USD");
		long viejo = Instant.now().getEpochSecond() - 3600;

		webhook(cuerpo, viejo, FirmaWebhookSandbox.firmar(SECRETO, viejo, cuerpo.getBytes(StandardCharsets.UTF_8)))
				.andExpect(status().isUnauthorized());
		assertThat(contarEventos(eventId)).isZero();
	}

	@Test
	void pagoExitosoAcreditaConAsientoBalanceadoYDocumentoVerificable() throws Exception {
		String ref = crearOrdenPendiente(ALUMNO, "120.50", "EUR");
		String eventId = "evt-ok-" + UUID.randomUUID();
		String cuerpo = evento(eventId, "payment.succeeded", ref, "120.50", "EUR");

		webhookFirmado(cuerpo).andExpect(status().isOk())
				.andExpect(jsonPath("$.resultado").value("APLICADO"));
		assertThat(estadoOrden(ref)).isEqualTo("ACREDITADA");

		Long asientos = jdbc.sql("""
				SELECT COUNT(*) FROM pago_asiento a
				JOIN pago_orden o ON o.id = a.orden_id WHERE o.referencia = :ref
				""").param("ref", ref).query(Long.class).single();
		assertThat(asientos).isEqualTo(1L);

		Map<String, Object> lineas = jdbc.sql("""
				SELECT COALESCE(SUM(l.debe), 0) AS debe, COALESCE(SUM(l.haber), 0) AS haber
				FROM pago_asiento_linea l JOIN pago_asiento a ON a.id = l.asiento_id
				JOIN pago_orden o ON o.id = a.orden_id WHERE o.referencia = :ref
				""").param("ref", ref).query().singleRow();
		assertThat(((java.math.BigDecimal) lineas.get("debe")).compareTo(new java.math.BigDecimal("120.50")))
				.isZero();
		assertThat(((java.math.BigDecimal) lineas.get("haber")).compareTo(new java.math.BigDecimal("120.50")))
				.isZero();

		String id = idDeReferencia(ref);
		mvc.perform(get(RUTA_API + "/ordenes/" + id + "/documento").with(user(ALUMNO).roles("ALUMNO")))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.tipo").value("CONFIRMACION"))
				.andExpect(jsonPath("$.aviso").value("DOCUMENTO DEMO SINTETICO - SIN VALOR FISCAL"));

		// Reenvio del mismo evento: idempotente, sin segunda conciliacion.
		webhookFirmado(cuerpo).andExpect(status().isOk())
				.andExpect(jsonPath("$.resultado").value("DUPLICADO"));
		assertThat(contarAsientos(ref)).isEqualTo(1L);
	}

	@Test
	void montoAlteradoEnWebhookSeRechazaSinAcreditar() throws Exception {
		String ref = crearOrdenPendiente(ALUMNO, "45.00", "USD");
		String eventId = "evt-monto-" + UUID.randomUUID();

		webhookFirmado(evento(eventId, "payment.succeeded", ref, "45.01", "USD"))
				.andExpect(status().isUnprocessableEntity())
				.andExpect(jsonPath("$.resultado").value("RECHAZADO_MONTO"));

		assertThat(estadoOrden(ref)).isEqualTo("PENDIENTE");
		assertThat(contarAsientos(ref)).isZero();
	}

	@Test
	void eventosConcurrentesDelMismoPagoAcreditanUnaSolaVez() throws Exception {
		String ref = crearOrdenPendiente(ALUMNO, "77.00", "USD");
		String eventId = "evt-race-" + UUID.randomUUID();
		String cuerpo = evento(eventId, "payment.succeeded", ref, "77.00", "USD");

		ExecutorService pool = Executors.newFixedThreadPool(8);
		try {
			List<Callable<String>> tareas = new ArrayList<>();
			for (int i = 0; i < 8; i++) {
				tareas.add(() -> webhookFirmado(cuerpo).andReturn().getResponse().getContentAsString());
			}
			List<String> respuestas = new ArrayList<>();
			for (Future<String> f : pool.invokeAll(tareas)) {
				respuestas.add(f.get());
			}
			long aplicados = respuestas.stream().filter(r -> r.contains("\"APLICADO\"")).count();
			assertThat(aplicados).isEqualTo(1L);
		} finally {
			pool.shutdown();
		}
		assertThat(contarEventos(eventId)).isEqualTo(1L);
		assertThat(contarAsientos(ref)).isEqualTo(1L);
	}

	@Test
	void pagoFallidoRechazaLaOrdenPendiente() throws Exception {
		String ref = crearOrdenPendiente(ALUMNO, "30.00", "USD");
		webhookFirmado(evento("evt-fail-" + UUID.randomUUID(), "payment.failed", ref, "30.00", "USD"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.resultado").value("APLICADO"));
		assertThat(estadoOrden(ref)).isEqualTo("RECHAZADA");
		assertThat(contarAsientos(ref)).isZero();
	}

	@Test
	void referenciaDesconocidaDevuelveNotFound() throws Exception {
		webhookFirmado(evento("evt-ref-" + UUID.randomUUID(), "payment.succeeded", "PAG-NOEXISTE0000000",
				"10.00", "USD"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.resultado").value("REFERENCIA_DESCONOCIDA"));
	}

	@Test
	void ordenAjenaNoSeVeNiSeEnumera() throws Exception {
		String ref = crearOrdenPendiente(ALUMNO, "15.00", "USD");
		String id = idDeReferencia(ref);

		mvc.perform(get(RUTA_API + "/ordenes/" + id).with(user(OTRO_ALUMNO).roles("ALUMNO")))
				.andExpect(status().isNotFound());
		mvc.perform(get(RUTA_API + "/ordenes/" + id).with(user(ALUMNO).roles("ALUMNO")))
				.andExpect(status().isOk());
		mvc.perform(get(RUTA_API + "/ordenes/" + id).with(user(ADMIN).roles("ADMINISTRADOR")))
				.andExpect(status().isOk());
	}

	@Test
	void documentoAlteradoEnBaseNoSeEntregaComoValido() throws Exception {
		String ref = crearOrdenPendiente(ALUMNO, "60.00", "USD");
		webhookFirmado(evento("evt-tamper-" + UUID.randomUUID(), "payment.succeeded", ref, "60.00", "USD"))
				.andExpect(status().isOk());
		String id = idDeReferencia(ref);

		jdbc.sql("UPDATE pago_documento SET sha256 = :h WHERE orden_id = :id")
				.param("h", "f".repeat(64)).param("id", UUID.fromString(id)).update();

		mvc.perform(get(RUTA_API + "/ordenes/" + id + "/documento").with(user(ALUMNO).roles("ALUMNO")))
				.andExpect(status().isInternalServerError())
				.andExpect(jsonPath("$.codigo").value("DOCUMENTO_INTEGRIDAD"));
	}

	@Test
	void conciliacionSoloParaAdministracionYCuadra() throws Exception {
		String ref = crearOrdenPendiente(ALUMNO, "99.99", "USD");
		webhookFirmado(evento("evt-conc-" + UUID.randomUUID(), "payment.succeeded", ref, "99.99", "USD"))
				.andExpect(status().isOk());
		LocalDate hoy = LocalDate.now(ZoneOffset.UTC);

		mvc.perform(get(RUTA_API + "/conciliacion").param("desde", hoy.toString()).param("hasta", hoy.toString())
						.with(user(ALUMNO).roles("ALUMNO")))
				.andExpect(status().isForbidden());

		mvc.perform(get(RUTA_API + "/conciliacion").param("desde", hoy.toString()).param("hasta", hoy.toString())
						.with(user(ADMIN).roles("ADMINISTRADOR")))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.cuadra").value(true))
				.andExpect(jsonPath("$.asientosDesbalanceados").value(0))
				.andExpect(jsonPath("$.acreditadasSinAsiento").value(0));
	}

	@Test
	void sembradoDemoEsIdempotente() throws Exception {
		servicio.sembrarDemo();
		servicio.sembrarDemo();

		Long filas = jdbc.sql("SELECT COUNT(*) FROM pago_orden WHERE pagador_ref = 'alumno-demo-01'")
				.query(Long.class).single();
		assertThat(filas).isEqualTo(1L);

		mvc.perform(get(RUTA_API + "/ordenes/00000000-2027-4e01-8000-000000000001")
						.with(user("alumno-demo-01").roles("ALUMNO")))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.estado").value("PENDIENTE"))
				.andExpect(jsonPath("$.referencia").value("PAG-DEMO2027000001"));
	}

	// ---- ayudas ----

	private ResultActions crearOrden(String usuario, String key, String cuerpo) throws Exception {
		return mvc.perform(post(RUTA_API + "/ordenes")
				.with(user(usuario).roles("ALUMNO"))
				.with(csrf())
				.header("Idempotency-Key", key)
				.contentType(MediaType.APPLICATION_JSON)
				.content(cuerpo));
	}

	private String crearOrdenPendiente(String usuario, String monto, String moneda) throws Exception {
		String key = "k-" + UUID.randomUUID();
		MvcResult r = crearOrden(usuario, key, orden("UNIV-DEMO-A", "Concepto sintetico", monto, moneda))
				.andExpect(status().isCreated())
				.andReturn();
		return (String) leer(r).get("referencia");
	}

	private ResultActions webhookFirmado(String cuerpo) throws Exception {
		long ts = Instant.now().getEpochSecond();
		return webhook(cuerpo, ts, FirmaWebhookSandbox.firmar(SECRETO, ts, cuerpo.getBytes(StandardCharsets.UTF_8)));
	}

	private ResultActions webhook(String cuerpo, long ts, String firma) throws Exception {
		return mvc.perform(post(RUTA_API + "/webhooks/sandbox")
				.contentType(MediaType.APPLICATION_JSON)
				.header("X-Sandbox-Timestamp", Long.toString(ts))
				.header("X-Sandbox-Signature", firma)
				.content(cuerpo));
	}

	private String idDeReferencia(String ref) {
		return jdbc.sql("SELECT id::text FROM pago_orden WHERE referencia = :ref")
				.param("ref", ref).query(String.class).single();
	}

	private String estadoOrden(String ref) {
		return jdbc.sql("SELECT estado FROM pago_orden WHERE referencia = :ref")
				.param("ref", ref).query(String.class).single();
	}

	private long contarEventos(String eventId) {
		return jdbc.sql("SELECT COUNT(*) FROM pago_evento_proveedor WHERE event_id = :id")
				.param("id", eventId).query(Long.class).single();
	}

	private long contarAsientos(String ref) {
		return jdbc.sql("""
				SELECT COUNT(*) FROM pago_asiento a JOIN pago_orden o ON o.id = a.orden_id
				WHERE o.referencia = :ref
				""").param("ref", ref).query(Long.class).single();
	}

	private Map<String, Object> leer(MvcResult r) throws Exception {
		return json.readValue(r.getResponse().getContentAsByteArray(), Map.class);
	}

	private static String orden(String institucion, String concepto, String monto, String moneda) {
		return """
				{"institucion":"%s","concepto":"%s","monto":"%s","moneda":"%s"}
				""".formatted(institucion, concepto, monto, moneda);
	}

	private static String evento(String eventId, String tipo, String ref, String monto, String moneda) {
		return """
				{"eventId":"%s","tipo":"%s","referencia":"%s","monto":"%s","moneda":"%s"}
				""".formatted(eventId, tipo, ref, monto, moneda);
	}
}
