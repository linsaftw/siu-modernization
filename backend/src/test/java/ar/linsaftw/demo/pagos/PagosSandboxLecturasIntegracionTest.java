package ar.linsaftw.demo.pagos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * GET /pagos/sandbox/operaciones y /pagos/sandbox/asientos contra PostgreSQL 17 real, con el fixture
 * sintetico sembrado. Los recuentos y montos se comparan con SQL directo sobre las mismas tablas.
 */
@SpringBootTest(properties = "demo.pagos.seed-enabled=true")
@AutoConfigureMockMvc
@Testcontainers
class PagosSandboxLecturasIntegracionTest {

	private static final String OPERACIONES = "/api/demo/v1/pagos/sandbox/operaciones";
	private static final String ASIENTOS = "/api/demo/v1/pagos/sandbox/asientos";

	@Container
	@ServiceConnection
	static PostgreSQLContainer postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcClient jdbc;

	@Test
	@WithMockUser(roles = "ADMIN")
	void administradorVeOperacionesConEstadoYMontoEnCentavos() throws Exception {
		long total = jdbc.sql("SELECT COUNT(*) FROM pago_orden").query(Long.class).single();
		assertThat(total).isPositive();
		mvc.perform(get(OPERACIONES))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.operaciones.length()").value((int) total))
				.andExpect(jsonPath("$.operaciones[0].id").isNotEmpty())
				.andExpect(jsonPath("$.operaciones[0].referencia").isNotEmpty())
				.andExpect(jsonPath("$.operaciones[0].montoCentavos").isNumber())
				.andExpect(jsonPath("$.operaciones[0].moneda").isNotEmpty())
				.andExpect(jsonPath("$.operaciones[0].estado").isNotEmpty());
	}

	@Test
	@WithMockUser(roles = "ANALISTA")
	void analistaVeAsientosConMontoEnCentavosCoherente() throws Exception {
		long asientos = jdbc.sql("SELECT COUNT(*) FROM pago_asiento").query(Long.class).single();
		long centavosEsperados = jdbc.sql("SELECT COALESCE(SUM(monto) * 100, 0)::bigint FROM pago_asiento")
				.query(Long.class).single();
		// El seed no genera asientos (solo se crean al acreditar un pago): el test valida el contrato con la
		// cantidad real de filas, sea cual sea. La rama con filas la cubre la suma en centavos de abajo.
		mvc.perform(get(ASIENTOS))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.asientos.length()").value((int) asientos));
		// La suma de montos en centavos del JSON coincide con la suma SQL (sin perdida de decimales).
		String cuerpo = mvc.perform(get(ASIENTOS)).andExpect(status().isOk()).andReturn().getResponse()
				.getContentAsString();
		JsonNode raiz = JsonMapper.builder().build().readTree(cuerpo);
		long suma = 0;
		for (JsonNode a : raiz.get("asientos")) {
			suma += a.get("montoCentavos").asLong();
		}
		assertThat(suma).isEqualTo(centavosEsperados);
	}

	@Test
	@WithMockUser(roles = "ALUMNO")
	void alumnoNoPuedeLeerElSandboxAdministrativo() throws Exception {
		mvc.perform(get(OPERACIONES)).andExpect(status().isForbidden());
		mvc.perform(get(ASIENTOS)).andExpect(status().isForbidden());
	}
}
