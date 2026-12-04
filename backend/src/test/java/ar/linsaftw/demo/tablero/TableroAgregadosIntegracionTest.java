package ar.linsaftw.demo.tablero;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * GET /tablero/agregados: retencion por carrera con k-anonimato. Datos sinteticos sobre PostgreSQL 17 real.
 * Con k = 5: TDS (50 ingresantes) se publica; LCD (3 ingresantes) se suprime sin cifras.
 */
@SpringBootTest(properties = "demo.tablero.seed=false")
@AutoConfigureMockMvc
@Testcontainers
class TableroAgregadosIntegracionTest {

	private static final String RUTA = "/api/demo/v1/tablero/agregados";

	@Container
	@ServiceConnection
	static PostgreSQLContainer postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	@Autowired
	private MockMvc mvc;

	@Autowired
	private JdbcTemplate jdbc;

	@BeforeEach
	void datosSinteticos() {
		jdbc.update("DELETE FROM tab_retencion");
		jdbc.update("INSERT INTO tab_retencion (institucion, carrera, cohorte, periodo, ingresantes, retenidos) VALUES "
				+ "('INST-AG-1', 'TDS', '2025-1', '2027-1', 40, 30),"
				+ "('INST-AG-1', 'TDS', '2025-2', '2027-1', 10, 5),"
				+ "('INST-AG-1', 'LCD', '2025-1', '2027-1', 3, 1),"
				+ "('INST-AG-2', 'TDS', '2025-1', '2027-1', 900, 800)");
	}

	@Test
	@WithMockUser(roles = "ANALISTA")
	void publicaGruposConPoblacionDeAlMenosKYSuprimeLosChicos() throws Exception {
		mvc.perform(get(RUTA).param("institucion", "INST-AG-1").param("periodo", "2027-1"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.filas.length()").value(2))
				.andExpect(jsonPath("$.filas[0].grupo").value("LCD"))
				.andExpect(jsonPath("$.filas[0].suprimido").value(true))
				.andExpect(jsonPath("$.filas[0].poblacion").doesNotExist())
				.andExpect(jsonPath("$.filas[0].retenidos").doesNotExist())
				.andExpect(jsonPath("$.filas[1].grupo").value("TDS"))
				.andExpect(jsonPath("$.filas[1].suprimido").value(false))
				.andExpect(jsonPath("$.filas[1].poblacion").value(50))
				.andExpect(jsonPath("$.filas[1].retenidos").value(35));
	}

	@Test
	@WithMockUser(roles = "ADMIN")
	void filtraPorCarreraYNuncaCruzaInstituciones() throws Exception {
		mvc.perform(get(RUTA).param("institucion", "INST-AG-1").param("periodo", "2027-1").param("carrera", "TDS"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.filas.length()").value(1))
				.andExpect(jsonPath("$.filas[0].poblacion").value(50));
		mvc.perform(get(RUTA).param("institucion", "INST-AG-2").param("periodo", "2027-1"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.filas.length()").value(1))
				.andExpect(jsonPath("$.filas[0].poblacion").value(900));
	}

	@Test
	@WithMockUser(roles = "ANALISTA")
	void periodoEsObligatorioYLosParametrosSeValidan() throws Exception {
		mvc.perform(get(RUTA).param("institucion", "INST-AG-1")).andExpect(status().isBadRequest());
		mvc.perform(get(RUTA).param("institucion", "INST-AG-1").param("periodo", "2027-9"))
				.andExpect(status().isBadRequest());
		mvc.perform(get(RUTA).param("institucion", "inst con espacios").param("periodo", "2027-1"))
				.andExpect(status().isBadRequest());
	}

	@Test
	@WithMockUser(roles = "ALUMNO")
	void rolSinLecturaRecibeProhibido() throws Exception {
		mvc.perform(get(RUTA).param("institucion", "INST-AG-1").param("periodo", "2027-1"))
				.andExpect(status().isForbidden());
	}
}
