package ar.linsaftw.demo.simulador;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.math.BigDecimal;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integracion del simulador W03 contra PostgreSQL 17 real (Testcontainers), sin H2.
 * Datos 100 % sinteticos. La autenticacion usa un usuario ficticio; la autorizacion por rol es del modulo acceso.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class SimuladorIntegracionTest {

	@Container
	@ServiceConnection
	static PostgreSQLContainer postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	private static final String BASE = "/api/demo/v1/simulador/escenarios";

	@Autowired
	private MockMvc mvc;

	@Test
	void flujoCompletoPersisteCorridaYLaRecalculaConHashDistinto() throws Exception {
		String escId = crearEscenario("Escenario sintetico " + UUID.randomUUID());
		agregarDocente(escId, "DOC-01", "20", "18");
		agregarDocente(escId, "DOC-02", "10", null);
		agregarComision(escId, "MAT-A", "C1", 30, 25, "4", "2", "DOC-01");
		agregarComision(escId, "MAT-A", "C2", 30, 40, "4", "2", "DOC-01");
		String comisionSinDocente = agregarComision(escId, "MAT-B", "C1", 20, 15, "6", "3", null);
		agregarComision(escId, "MAT-B", "C2", 20, 18, "6", "3", "DOC-02");
		ejecutar(post(BASE + "/" + escId + "/restricciones").with(user("analista-demo")).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"tipo\":\"HORAS_TOTAL_MAX_DOCENTE\",\"valor\":10}"), 201);

		String corrida1 = ejecutar(post(BASE + "/" + escId + "/corridas").with(user("analista-demo")).with(csrf()),
				201);
		assertThat(JsonPath.<Number>read(corrida1, "$.resultado.horasFrenteRequeridas").doubleValue()).isEqualTo(20.0);
		assertThat(JsonPath.<Number>read(corrida1, "$.resultado.horasFrenteAsignadas").doubleValue()).isEqualTo(14.0);
		assertThat(JsonPath.<Number>read(corrida1, "$.resultado.coberturaFrentePct").doubleValue()).isEqualTo(70.0);
		assertThat(JsonPath.<Number>read(corrida1, "$.resultado.horasAsignadasSemana.base").doubleValue())
				.isEqualTo(21.0);
		assertThat(JsonPath.<Number>read(corrida1, "$.resultado.sinCupoBase").intValue()).isEqualTo(10);
		java.util.List<String> codigos = JsonPath.read(corrida1, "$.resultado.violaciones[*].codigo");
		assertThat(codigos).contains("SIN_DOCENTE", "SIN_CUPO", "TOTAL_SUPERA_MAXIMO");
		String hash1 = JsonPath.read(corrida1, "$.corrida.hashEntradas");
		assertThat(hash1).hasSize(64);

		// El resultado vivo y la corrida persistida comparten hash: la corrida es reproducible.
		String vivo = ejecutar(get(BASE + "/" + escId + "/resultado").with(user("analista-demo")), 200);
		assertThat(JsonPath.<String>read(vivo, "$.hashEntradas")).isEqualTo(hash1);

		// Reasignar la comision sin docente cambia la version del escenario y el hash de entradas.
		String asignada = ejecutar(put(BASE + "/" + escId + "/comisiones/" + comisionSinDocente + "/docente")
				.with(user("analista-demo")).with(csrf()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"docenteCodigo\":\"DOC-01\"}"), 200);
		assertThat(JsonPath.<String>read(asignada, "$.docenteCodigo")).isEqualTo("DOC-01");

		String corrida2 = ejecutar(post(BASE + "/" + escId + "/corridas").with(user("analista-demo")).with(csrf()),
				201);
		assertThat(JsonPath.<String>read(corrida2, "$.corrida.hashEntradas")).isNotEqualTo(hash1);
		assertThat(JsonPath.<Number>read(corrida2, "$.corrida.escenarioVersion").longValue())
				.isGreaterThan(JsonPath.<Number>read(corrida1, "$.corrida.escenarioVersion").longValue());
		assertThat(JsonPath.<Number>read(corrida2, "$.resultado.coberturaFrentePct").doubleValue()).isEqualTo(100.0);

		String historial = ejecutar(get(BASE + "/" + escId + "/corridas").with(user("analista-demo")), 200);
		assertThat(JsonPath.<java.util.List<Object>>read(historial, "$")).hasSize(2);

		String detalle = ejecutar(get(BASE + "/" + escId).with(user("analista-demo")), 200);
		assertThat(JsonPath.<java.util.List<Object>>read(detalle, "$.docentes")).hasSize(2);
		assertThat(JsonPath.<java.util.List<Object>>read(detalle, "$.comisiones")).hasSize(4);
	}

	@Test
	void rechazaDatosInvalidosDuplicadosYReferenciasInexistentes() throws Exception {
		String escId = crearEscenario("Escenario validacion " + UUID.randomUUID());
		agregarDocente(escId, "DOC-10", "12", "12");

		mvc.perform(post(BASE).with(user("analista-demo")).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"institucion\":\"INST-DEMO\",\"periodo\":\"2027-1\",\"nombre\":\"x\","
						+ "\"semanasDictado\":0,\"costoHoraReferencia\":1.00}"))
				.andExpect(status().isBadRequest());

		ejecutar(post(BASE + "/" + escId + "/docentes").with(user("analista-demo")).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"codigo\":\"DOC-10\",\"horasContratadas\":5}"), 409);

		ejecutar(post(BASE + "/" + escId + "/comisiones").with(user("analista-demo")).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"materia\":\"MAT-Z\",\"comision\":\"C1\",\"cupoMaximo\":20,\"alumnosEsperados\":10,"
						+ "\"horasFrenteSemana\":4,\"horasNoDocentesSemana\":1,\"docenteCodigo\":\"NO-EXISTE\"}"), 400);

		ejecutar(get(BASE + "/" + UUID.randomUUID()).with(user("analista-demo")), 404);
		ejecutar(post(BASE + "/" + UUID.randomUUID() + "/corridas").with(user("analista-demo")).with(csrf()), 404);
	}

	@Test
	void listadoFiltraPorInstitucionYPeriodo() throws Exception {
		String periodo = "2099-" + UUID.randomUUID().toString().substring(0, 6);
		ejecutar(post(BASE).with(user("analista-demo")).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"institucion\":\"INST-FILTRO\",\"periodo\":\"" + periodo
						+ "\",\"nombre\":\"Sintetico\",\"semanasDictado\":12,\"costoHoraReferencia\":1500.50}"), 201);

		String lista = ejecutar(get(BASE).with(user("analista-demo"))
				.param("institucion", "INST-FILTRO").param("periodo", periodo), 200);
		assertThat(JsonPath.<java.util.List<Object>>read(lista, "$")).hasSize(1);
		assertThat(new BigDecimal(JsonPath.<Number>read(lista, "$[0].incertidumbre").toString()))
				.isEqualByComparingTo("0.1");
	}

	private String crearEscenario(String nombre) throws Exception {
		String cuerpo = ejecutar(post(BASE).with(user("analista-demo")).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"institucion\":\"INST-DEMO\",\"periodo\":\"2027-1\",\"nombre\":\"" + nombre
						+ "\",\"semanasDictado\":10,\"costoHoraReferencia\":2.00}"), 201);
		return JsonPath.read(cuerpo, "$.id");
	}

	private String agregarDocente(String escId, String codigo, String contratadas, String reportadas)
			throws Exception {
		String reportadaJson = reportadas == null ? "null" : reportadas;
		String cuerpo = ejecutar(post(BASE + "/" + escId + "/docentes").with(user("analista-demo")).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"codigo\":\"" + codigo + "\",\"horasContratadas\":" + contratadas
						+ ",\"horasReportadas\":" + reportadaJson + "}"), 201);
		return JsonPath.read(cuerpo, "$.id");
	}

	private String agregarComision(String escId, String materia, String comision, int cupo, int alumnos,
			String frente, String noDocentes, String docente) throws Exception {
		String docenteJson = docente == null ? "null" : "\"" + docente + "\"";
		String cuerpo = ejecutar(post(BASE + "/" + escId + "/comisiones").with(user("analista-demo")).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"materia\":\"" + materia + "\",\"comision\":\"" + comision + "\",\"cupoMaximo\":" + cupo
						+ ",\"alumnosEsperados\":" + alumnos + ",\"horasFrenteSemana\":" + frente
						+ ",\"horasNoDocentesSemana\":" + noDocentes + ",\"docenteCodigo\":" + docenteJson + "}"),
						201);
		return JsonPath.read(cuerpo, "$.id");
	}

	private String ejecutar(MockHttpServletRequestBuilder req, int estadoEsperado) throws Exception {
		MvcResult r = mvc.perform(req).andExpect(status().is(estadoEsperado)).andReturn();
		return r.getResponse().getContentAsString();
	}
}
