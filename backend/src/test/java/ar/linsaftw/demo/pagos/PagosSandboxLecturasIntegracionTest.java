package ar.linsaftw.demo.pagos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import ar.linsaftw.demo.pagos.aplicacion.PagosService;
import ar.linsaftw.demo.pagos.dominio.DocumentoPago;
import ar.linsaftw.demo.pagos.dominio.EventoWebhook;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * GET /pagos/sandbox/operaciones y /pagos/sandbox/asientos contra PostgreSQL 17 real, con el fixture
 * sintetico sembrado. Las lecturas se filtran por la institucion de la sesion (autoridad INSTITUCION_&lt;id&gt;),
 * nunca por parametros del request. Los recuentos y montos se comparan con SQL directo.
 */
@SpringBootTest(properties = "demo.pagos.seed-enabled=true")
@AutoConfigureMockMvc
@Testcontainers
class PagosSandboxLecturasIntegracionTest {

	private static final String OPERACIONES = "/api/demo/v1/pagos/sandbox/operaciones";
	private static final String ASIENTOS = "/api/demo/v1/pagos/sandbox/asientos";
	private static final String CODIGO_A = "UNIV-DEMO-A";
	private static final String CODIGO_B = "UNIV-DEMO-B";
	private static final String REF_A = "PAG-DEMO2027000001";
	private static final String EVENTO_A = "evt-sandbox-lectura-01";

	@Container
	@ServiceConnection
	static PostgreSQLContainer postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	PagosService servicio;

	private long institucionA;
	private long institucionB;

	@BeforeEach
	void prepararInstitucionesYAcreditacion() {
		jdbc.sql("INSERT INTO acc_institucion (codigo, nombre) VALUES (:a, 'Sintetica A'), (:b, 'Sintetica B') "
				+ "ON CONFLICT (codigo) DO NOTHING")
				.param("a", CODIGO_A).param("b", CODIGO_B).update();
		institucionA = jdbc.sql("SELECT id FROM acc_institucion WHERE codigo = :c").param("c", CODIGO_A)
				.query(Long.class).single();
		institucionB = jdbc.sql("SELECT id FROM acc_institucion WHERE codigo = :c").param("c", CODIGO_B)
				.query(Long.class).single();
		// Acredita la orden demo de A: genera un asiento real. Idempotente por event_id (reenvios = DUPLICADO).
		servicio.procesarWebhook(new EventoWebhook(EVENTO_A, EventoWebhook.PAGO_EXITOSO, REF_A,
				new BigDecimal("45.00"), "USD"), DocumentoPago.sha256Hex(EVENTO_A));
	}

	private static RequestPostProcessor sesion(String rol, long institucion) {
		return user("sintetico-" + rol).authorities(
				new SimpleGrantedAuthority("ROLE_" + rol),
				new SimpleGrantedAuthority("INSTITUCION_" + institucion));
	}

	@Test
	void administradorVeSoloOperacionesDeSuInstitucion() throws Exception {
		long totalA = jdbc.sql("SELECT COUNT(*) FROM pago_orden WHERE institucion_codigo = :c").param("c", CODIGO_A)
				.query(Long.class).single();
		long totalTodas = jdbc.sql("SELECT COUNT(*) FROM pago_orden").query(Long.class).single();
		assertThat(totalA).isPositive().isLessThan(totalTodas);
		mvc.perform(get(OPERACIONES).with(sesion("ADMIN", institucionA)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.operaciones.length()").value((int) totalA))
				.andExpect(jsonPath("$.operaciones[0].montoCentavos").isNumber())
				.andExpect(jsonPath("$.operaciones[0].estado").isNotEmpty());
	}

	@Test
	void operacionesDeOtraInstitucionNoSeMezclan() throws Exception {
		long totalB = jdbc.sql("SELECT COUNT(*) FROM pago_orden WHERE institucion_codigo = :c").param("c", CODIGO_B)
				.query(Long.class).single();
		mvc.perform(get(OPERACIONES).with(sesion("ANALISTA", institucionB)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.operaciones.length()").value((int) totalB))
				.andExpect(jsonPath("$.operaciones[?(@.referencia == '" + REF_A + "')]").isEmpty());
	}

	@Test
	void analistaVeAsientoRealDeSuInstitucionConMontoEnCentavos() throws Exception {
		long asientosA = jdbc.sql("""
				SELECT COUNT(*) FROM pago_asiento a JOIN pago_orden o ON o.id = a.orden_id
				WHERE o.institucion_codigo = :c
				""").param("c", CODIGO_A).query(Long.class).single();
		long centavosA = jdbc.sql("""
				SELECT COALESCE(SUM(a.monto) * 100, 0)::bigint FROM pago_asiento a
				JOIN pago_orden o ON o.id = a.orden_id WHERE o.institucion_codigo = :c
				""").param("c", CODIGO_A).query(Long.class).single();
		// Caso no vacio: la orden demo de A fue acreditada en @BeforeEach, asi que hay al menos un asiento.
		assertThat(asientosA).isPositive();
		String cuerpo = mvc.perform(get(ASIENTOS).with(sesion("ANALISTA", institucionA)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.asientos.length()").value((int) asientosA))
				.andExpect(jsonPath("$.asientos[0].referencia").value(REF_A))
				.andExpect(jsonPath("$.asientos[0].montoCentavos").value(4500))
				.andReturn().getResponse().getContentAsString();
		JsonNode raiz = JsonMapper.builder().build().readTree(cuerpo);
		long suma = 0;
		for (JsonNode a : raiz.get("asientos")) {
			suma += a.get("montoCentavos").asLong();
		}
		assertThat(suma).isEqualTo(centavosA);
	}

	@Test
	void institucionSinAsientosRecibeListaVacia() throws Exception {
		// B no tiene asientos: la lectura de A no se filtra hacia B.
		mvc.perform(get(ASIENTOS).with(sesion("ADMIN", institucionB)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.asientos.length()").value(0));
	}

	@Test
	void sesionSinInstitucionNoLeeDatos() throws Exception {
		mvc.perform(get(OPERACIONES).with(user("sin-tenant").authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
				.andExpect(status().is4xxClientError());
	}

	@Test
	void alumnoNoPuedeLeerElSandboxAdministrativo() throws Exception {
		mvc.perform(get(OPERACIONES).with(sesion("ALUMNO", institucionA))).andExpect(status().isForbidden());
		mvc.perform(get(ASIENTOS).with(sesion("ALUMNO", institucionA))).andExpect(status().isForbidden());
	}
}
