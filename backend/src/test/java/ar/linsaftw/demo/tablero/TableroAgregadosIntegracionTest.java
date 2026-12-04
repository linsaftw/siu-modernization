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
 * La institucion sale de la sesion (INSTITUCION_&lt;id&gt;): pedir otra institucion responde 403.
 * Tenants de prueba: INST-AG-1 = id 900001, INST-AG-2 = id 900002 (ids fijos para anotaciones de seguridad).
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
		jdbc.update("INSERT INTO acc_institucion (id, codigo, nombre) OVERRIDING SYSTEM VALUE VALUES "
				+ "(900001, 'INST-AG-1', 'Tenant de prueba 1'), (900002, 'INST-AG-2', 'Tenant de prueba 2') "
				+ "ON CONFLICT (codigo) DO NOTHING");
		jdbc.update("DELETE FROM tab_retencion");
		jdbc.update("INSERT INTO tab_retencion (institucion, carrera, cohorte, periodo, ingresantes, retenidos) VALUES "
				+ "('INST-AG-1', 'TDS', '2025-1', '2027-1', 40, 30),"
				+ "('INST-AG-1', 'TDS', '2025-2', '2027-1', 10, 5),"
				+ "('INST-AG-1', 'LCD', '2025-1', '2027-1', 3, 1),"
				+ "('INST-AG-2', 'TDS', '2025-1', '2027-1', 900, 800)");
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900001"})
	void publicaGruposConPoblacionDeAlMenosKYSuprimeLosChicos() throws Exception {
		mvc.perform(get(RUTA).param("periodo", "2027-1"))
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
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900001"})
	void institucionIgualALaDeSesionSeAceptaYNoCambiaElResultado() throws Exception {
		mvc.perform(get(RUTA).param("institucion", "INST-AG-1").param("periodo", "2027-1"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.filas.length()").value(2))
				.andExpect(jsonPath("$.filas[1].poblacion").value(50));
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900001"})
	void institucionAjenaRespondeProhibidoSinCifras() throws Exception {
		mvc.perform(get(RUTA).param("institucion", "INST-AG-2").param("periodo", "2027-1"))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.filas").doesNotExist());
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ADMIN", "INSTITUCION_900002"})
	void filtraPorCarreraYNuncaCruzaInstituciones() throws Exception {
		mvc.perform(get(RUTA).param("periodo", "2027-1").param("carrera", "TDS"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.filas.length()").value(1))
				.andExpect(jsonPath("$.filas[0].poblacion").value(900));
		mvc.perform(get(RUTA).param("institucion", "INST-AG-1").param("periodo", "2027-1"))
				.andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900001"})
	void periodoEsObligatorioYLosParametrosSeValidan() throws Exception {
		mvc.perform(get(RUTA)).andExpect(status().isBadRequest());
		mvc.perform(get(RUTA).param("periodo", "2027-9"))
				.andExpect(status().isBadRequest());
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA"})
	void analistaSinInstitucionEnLaSesionRecibeProhibido() throws Exception {
		mvc.perform(get(RUTA).param("periodo", "2027-1")).andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_999999"})
	void institucionDeSesionInexistenteRecibeProhibido() throws Exception {
		mvc.perform(get(RUTA).param("periodo", "2027-1")).andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ALUMNO", "INSTITUCION_900001"})
	void rolSinLecturaRecibeProhibido() throws Exception {
		mvc.perform(get(RUTA).param("periodo", "2027-1")).andExpect(status().isForbidden());
	}
}
