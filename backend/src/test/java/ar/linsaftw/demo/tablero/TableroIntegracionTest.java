package ar.linsaftw.demo.tablero;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Pruebas de integracion del tablero contra PostgreSQL 17 real (Testcontainers), sin H2.
 * Datos sinteticos deterministas (semilla 2027).
 */
@SpringBootTest(properties = "demo.tablero.seed=false")
@AutoConfigureMockMvc
@Testcontainers
class TableroIntegracionTest {

	@Container
	@ServiceConnection
	static PostgreSQLContainer postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	private static final String BASE = "/api/demo/v1/tablero";
	/** Tenants propios de esta prueba (no los de la demo INST-SINT-A/B): el seed demo no debe interferir. */
	private static final List<String> INSTITUCIONES_PRUEBA = List.of("INST-DEMO-01", "INST-DEMO-02");

	@Autowired
	private MockMvc mvc;

	@Autowired
	private TableroDemoSeeder seeder;

	@Autowired
	private JdbcTemplate jdbc;

	private final JsonMapper json = JsonMapper.builder().build();

	@BeforeEach
	void sembrarFixture() {
		// Tenants de prueba con ids fijos (900011 = INST-DEMO-01, 900012 = INST-DEMO-02) para las anotaciones de seguridad.
		jdbc.update("INSERT INTO acc_institucion (id, codigo, nombre) OVERRIDING SYSTEM VALUE VALUES "
				+ "(900011, 'INST-DEMO-01', 'Tenant demo 1'), (900012, 'INST-DEMO-02', 'Tenant demo 2') "
				+ "ON CONFLICT (codigo) DO NOTHING");
		seeder.sembrar(INSTITUCIONES_PRUEBA);
	}

	@Test
	void sembradoEsIdempotente() {
		long antes = contar("tab_oferta_comision") + contar("tab_retencion") + contar("tab_dedicacion");
		seeder.sembrar(INSTITUCIONES_PRUEBA);
		long despues = contar("tab_oferta_comision") + contar("tab_retencion") + contar("tab_dedicacion");
		assertThat(antes).isPositive();
		assertThat(despues).isEqualTo(antes);
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900011"})
	void ofertaCoincideConLaBaseYSuprimeGruposDeMenosDeCincoPersonas() throws Exception {
		MvcResult resultado = mvc.perform(get(BASE + "/oferta")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027-1"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.k").value(5))
				.andReturn();
		JsonNode cuerpo = json.readTree(resultado.getResponse().getContentAsString());

		Map<String, Long> esperado = new HashMap<>();
		jdbc.query("""
						SELECT materia, SUM(inscriptos) AS total FROM tab_oferta_comision
						WHERE institucion = ? AND periodo = ? GROUP BY materia""",
				rs -> {
					esperado.put(rs.getString("materia"), rs.getLong("total"));
				}, "INST-DEMO-01", "2027-1");

		int filas = 0;
		int suprimidas = 0;
		for (JsonNode fila : cuerpo.get("filas")) {
			filas++;
			String materia = fila.get("dimensiones").get("materia").asString();
			long total = esperado.get(materia);
			if (total >= 5) {
				assertThat(fila.get("suprimido").asBoolean()).isFalse();
				assertThat(fila.get("metricas").get("inscriptos").asLong()).isEqualTo(total);
			} else {
				suprimidas++;
				assertThat(fila.get("suprimido").asBoolean()).isTrue();
				assertThat(fila.get("metricas").get("inscriptos").isNull()).isTrue();
				assertThat(fila.get("metricas").get("ocupacion").isNull()).isTrue();
			}
		}
		assertThat(filas).isEqualTo(esperado.size());
		assertThat(suprimidas).isPositive();
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900012"})
	void institucionesNoSeCruzan() throws Exception {
		MvcResult resultado = mvc.perform(get(BASE + "/dedicaciones")
						.param("institucion", "INST-DEMO-02")
						.param("periodo", "2026-2"))
				.andExpect(status().isOk())
				.andReturn();
		JsonNode cuerpo = json.readTree(resultado.getResponse().getContentAsString());
		int k = cuerpo.get("k").asInt();
		// Los grupos con cargos < k se suprimen (no publican metricas): el total publicado debe
		// coincidir con la suma de los grupos publicables de la misma institucion, no con la suma
		// cruda que incluye grupos suprimidos.
		Long cargosPublicables = jdbc.queryForObject(
				"SELECT COALESCE(SUM(cargos), 0) FROM tab_dedicacion WHERE institucion = ? AND periodo = ? AND cargos >= ?",
				Long.class, "INST-DEMO-02", "2026-2", k);
		Integer filasEsperadas = jdbc.queryForObject(
				"SELECT COUNT(*) FROM tab_dedicacion WHERE institucion = ? AND periodo = ?",
				Integer.class, "INST-DEMO-02", "2026-2");
		long cargosRespuesta = 0;
		int filasRespuesta = 0;
		for (JsonNode fila : cuerpo.get("filas")) {
			filasRespuesta++;
			if (fila.get("suprimido").asBoolean()) {
				assertThat(fila.get("metricas").get("cargos").isNull()).isTrue();
			} else {
				cargosRespuesta += fila.get("metricas").get("cargos").asLong();
			}
		}
		assertThat(filasRespuesta).isEqualTo(filasEsperadas);
		assertThat(cargosRespuesta).isEqualTo(cargosPublicables);
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900011"})
	void retencionYCoberturaDevuelvenMetricasConsistentes() throws Exception {
		mvc.perform(get(BASE + "/retencion").param("institucion", "INST-DEMO-01"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.indicador").value("retencion"))
				.andExpect(jsonPath("$.filas").isArray());
		mvc.perform(get(BASE + "/cobertura")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2026-1"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.dimensiones[0]").value("carrera"));
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900011"})
	void exportCsvTraeEncabezadoDiccionarioYSupresionVacia() throws Exception {
		mvc.perform(get(BASE + "/oferta/export.csv")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027-1"))
				.andExpect(status().isOk())
				.andExpect(header().string("Content-Type", org.hamcrest.Matchers.startsWith("text/csv")))
				.andExpect(header().string("Content-Disposition",
						org.hamcrest.Matchers.containsString("attachment")))
				.andExpect(content().string(org.hamcrest.Matchers.startsWith(
						"materia,comisiones,cupo,inscriptos,ocupacion,suprimido\r\n")))
				.andExpect(content().string(org.hamcrest.Matchers.containsString("MAT-OPT-DEMO,,,,,true\r\n")));
	}

	@Test
	@WithMockUser(authorities = {"ROLE_DOCENTE", "INSTITUCION_900011"})
	void rolDocenteNoLeeAgregados() throws Exception {
		mvc.perform(get(BASE + "/oferta")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027-1"))
				.andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900011"})
	void validacionRechazaPeriodoAusenteYFiltrosNoAplicables() throws Exception {
		mvc.perform(get(BASE + "/oferta").param("institucion", "INST-DEMO-01"))
				.andExpect(status().isBadRequest());
		mvc.perform(get(BASE + "/oferta")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027/1"))
				.andExpect(status().isBadRequest());
		mvc.perform(get(BASE + "/dedicaciones")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027-1")
						.param("carrera", "CAR-ADM"))
				.andExpect(status().isBadRequest());
		mvc.perform(get(BASE + "/indicador-inexistente")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027-1"))
				.andExpect(status().isNotFound());
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900011"})
	void diccionarioPublicaKMinimoYCampos() throws Exception {
		mvc.perform(get(BASE + "/diccionario"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.kMinimoNormativo").value(5))
				.andExpect(jsonPath("$.kActual").value(5))
				.andExpect(jsonPath("$.campos").isArray());
		mvc.perform(get(BASE + "/diccionario").param("indicador", "retencion"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.campos[0].indicador").value("retencion"));
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900011"})
	void parametroInstitucionAjenaSeRechazaConProhibido() throws Exception {
		mvc.perform(get(BASE + "/oferta")
						.param("institucion", "INST-DEMO-02")
						.param("periodo", "2027-1"))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.filas").doesNotExist());
		mvc.perform(get(BASE + "/oferta/export.csv")
						.param("institucion", "INST-DEMO-02")
						.param("periodo", "2027-1"))
				.andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ALUMNO", "INSTITUCION_900011"})
	void rolAlumnoNoLeeIndicadores() throws Exception {
		mvc.perform(get(BASE + "/oferta")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027-1"))
				.andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ALUMNO", "INSTITUCION_900011"})
	void rolAlumnoNoLeeAgregadosNiExportaCsv() throws Exception {
		mvc.perform(get(BASE + "/agregados")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027-1"))
				.andExpect(status().isForbidden());
		mvc.perform(get(BASE + "/oferta/export.csv")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027-1"))
				.andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(authorities = {"ROLE_DOCENTE", "INSTITUCION_900011"})
	void rolDocenteNoLeeAgregadosNiExportaCsv() throws Exception {
		mvc.perform(get(BASE + "/agregados")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027-1"))
				.andExpect(status().isForbidden());
		mvc.perform(get(BASE + "/oferta/export.csv")
						.param("institucion", "INST-DEMO-01")
						.param("periodo", "2027-1"))
				.andExpect(status().isForbidden());
	}

	private long contar(String tabla) {
		Long total = jdbc.queryForObject("SELECT COUNT(*) FROM " + tabla, Long.class);
		return total == null ? 0L : total;
	}
}
