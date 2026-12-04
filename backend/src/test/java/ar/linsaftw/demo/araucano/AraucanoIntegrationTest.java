package ar.linsaftw.demo.araucano;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Assertions;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * A01 contra PostgreSQL 17 real (Testcontainers, sin H2). Cada prueba usa un periodo propio para aislar datos.
 * La sesion simulada es administradora del tenant INST-ARAU-T1 (id 900031). El aislamiento entre tenants y
 * los roles con login real estan en AraucanoAislamientoLoginRealIntegracionTest.
 */
@Testcontainers
@SpringBootTest(properties = {
		"araucano.export.permitir-layout-provisional=true",
		"araucano.sintetico.habilitado=true"
})
@WithMockUser(authorities = {"ROLE_ADMIN", "INSTITUCION_900031"})
class AraucanoIntegrationTest {

	private static final String BASE = "/api/demo/v1/araucano";
	private static final String TENANT = "INST-ARAU-T1";

	@Container
	@ServiceConnection
	static PostgreSQLContainer postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	@Autowired
	private WebApplicationContext contexto;

	@Autowired
	private JdbcClient jdbc;

	private MockMvc mvc;

	@BeforeEach
	void montarMvc() {
		jdbc.sql("INSERT INTO acc_institucion (id, codigo, nombre) OVERRIDING SYSTEM VALUE "
						+ "VALUES (900031, :codigo, 'Tenant A01 de prueba') ON CONFLICT (codigo) DO NOTHING")
				.param("codigo", TENANT)
				.update();
		mvc = MockMvcBuilders.webAppContextSetup(contexto).apply(springSecurity()).build();
	}

	@Test
	void catalogoUpsertEsIdempotente() throws Exception {
		String cuerpo = "{\"nombre\":\"Unidad de prueba\",\"activa\":true}";
		mvc.perform(put(BASE + "/instituciones/UAT01").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(cuerpo))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.codigo").value("UAT01"));
		mvc.perform(put(BASE + "/instituciones/UAT01").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(cuerpo))
				.andExpect(status().isOk());
		long filas = jdbc.sql("SELECT count(*) FROM araucano_institucion WHERE institucion = :inst AND codigo = 'UAT01'")
				.param("inst", TENANT)
				.query((rs, n) -> rs.getLong(1)).single();
		Assertions.assertEquals(1L, filas);
	}

	@Test
	void catalogoRechazaCodigoInvalidoConAccion() throws Exception {
		mvc.perform(put(BASE + "/titulos/TIT-01").with(csrf()).contentType(MediaType.APPLICATION_JSON)
						.content("{\"nombre\":\"Titulo\"}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("ARAU-400-CODIGO"))
				.andExpect(jsonPath("$.accion").isNotEmpty());
	}

	@Test
	void sinteticoEsIdempotenteYReiniciable() throws Exception {
		int anio = 2031;
		int primera = insertados(enviar(post(BASE + "/fuente-sintetica/" + anio).with(csrf())));
		Assertions.assertTrue(primera > 0);

		MvcResult segunda = enviar(post(BASE + "/fuente-sintetica/" + anio).with(csrf()));
		Assertions.assertEquals(0, insertados(segunda));

		mvc.perform(delete(BASE + "/fuente-sintetica/" + anio).with(csrf()))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("ARAU-400-CONFIRMACION"));
		mvc.perform(delete(BASE + "/fuente-sintetica/" + anio).with(csrf()).param("confirmar", "BORRAR-SINTETICO-" + anio))
				.andExpect(status().isOk());

		Assertions.assertEquals(primera, insertados(enviar(post(BASE + "/fuente-sintetica/" + anio).with(csrf()))));
	}

	@Test
	void exportacionEsIdempotenteYArchivo0ExcluyeAlumnosSinOferta() throws Exception {
		int anio = 2032;
		enviar(post(BASE + "/fuente-sintetica/" + anio).with(csrf()));
		String solicitud = "{\"archivos\":[0,1,2,3,13],\"codificacion\":\"UTF-8\"}";

		MvcResult primera = mvc.perform(post(BASE + "/periodos/" + anio + "/exportaciones").with(csrf())
						.contentType(MediaType.APPLICATION_JSON).content(solicitud))
				.andExpect(status().isOk())
				.andReturn();
		MvcResult segunda = mvc.perform(post(BASE + "/periodos/" + anio + "/exportaciones").with(csrf())
						.contentType(MediaType.APPLICATION_JSON).content(solicitud))
				.andExpect(status().isOk())
				.andReturn();
		Assertions.assertEquals(primera.getResponse().getContentAsString(), segunda.getResponse().getContentAsString());

		List<Object> ids = JsonPath.read(primera.getResponse().getContentAsString(), "$[*].id");
		long idArchivo0 = ((Number) ids.get(0)).longValue();
		String contenido = mvc.perform(get(BASE + "/exportaciones/" + idArchivo0 + "/contenido"))
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
		long lineas = contenido.lines().filter(l -> !l.isEmpty()).count();

		long alumnosConOferta = jdbc.sql("SELECT count(DISTINCT alumno_id) FROM araucano_fuente_registro "
						+ "WHERE institucion = :inst AND periodo_anio = :anio AND archivo = 1")
				.param("inst", TENANT)
				.param("anio", anio)
				.query((rs, n) -> rs.getLong(1)).single();
		Assertions.assertEquals(alumnosConOferta, lineas);
	}

	@Test
	void validacionDevuelveErroresAccionablesYNoPersisteNada() throws Exception {
		int anio = 2034;
		enviar(post(BASE + "/fuente-sintetica/" + anio).with(csrf()));
		jdbc.sql("INSERT INTO araucano_fuente_registro (institucion, periodo_anio, archivo, alumno_id, seq, tipo, fecha, "
						+ "codigo_actividad) VALUES (:inst, :anio, 2, 'ALU-900001', 1, 'PROMOCION', DATE '2035-06-01', 'X1')")
				.param("inst", TENANT)
				.param("anio", anio)
				.update();

		mvc.perform(post(BASE + "/periodos/" + anio + "/exportaciones").with(csrf())
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"archivos\":[2],\"codificacion\":\"UTF-8\"}"))
				.andExpect(status().isUnprocessableContent())
				.andExpect(jsonPath("$.codigo").value("ARAU-422-VALIDACION"))
				.andExpect(jsonPath("$.errores[0].archivo").value(2))
				.andExpect(jsonPath("$.errores[0].campo").value("fecha"))
				.andExpect(jsonPath("$.errores[0].codigo").value("FECHA_FUERA_DE_PERIODO"))
				.andExpect(jsonPath("$.errores[0].accion").isNotEmpty());

		long exportadas = jdbc.sql("SELECT count(*) FROM araucano_exportacion WHERE institucion = :inst AND periodo_anio = :anio")
				.param("inst", TENANT)
				.param("anio", anio)
				.query((rs, n) -> rs.getLong(1)).single();
		Assertions.assertEquals(0L, exportadas);
	}

	@Test
	void codificacionRechazaCaracteresNoRepresentablesYUtf8LosAcepta() throws Exception {
		int anio = 2036;
		enviar(post(BASE + "/fuente-sintetica/" + anio).with(csrf()));
		jdbc.sql("INSERT INTO araucano_fuente_registro (institucion, periodo_anio, archivo, alumno_id, seq, tipo, fecha, "
						+ "codigo_actividad) VALUES (:inst, :anio, 2, 'ALU-900002', 1, 'PROMOCION', DATE '2036-05-10', "
						+ "'ÑANDÚ✓')")
				.param("inst", TENANT)
				.param("anio", anio)
				.update();

		mvc.perform(post(BASE + "/periodos/" + anio + "/exportaciones").with(csrf())
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"archivos\":[2],\"codificacion\":\"ISO-8859-1\"}"))
				.andExpect(status().isUnprocessableContent())
				.andExpect(jsonPath("$.errores[0].codigo").value("CARACTER_NO_CODIFICABLE"))
				.andExpect(jsonPath("$.errores[0].campo").value("codigo_actividad"));

		mvc.perform(post(BASE + "/periodos/" + anio + "/exportaciones").with(csrf())
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"archivos\":[2],\"codificacion\":\"UTF-8\"}"))
				.andExpect(status().isOk());
	}

	@Test
	void periodoFueraDeRangoEsError400Accionable() throws Exception {
		mvc.perform(post(BASE + "/fuente-sintetica/1700").with(csrf()))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("ARAU-400-PERIODO"));
	}

	@Test
	@WithMockUser(authorities = {"ROLE_ANALISTA", "INSTITUCION_900031"})
	void analistaLeePeroNoExportaNiSiembra() throws Exception {
		mvc.perform(get(BASE + "/titulos"))
				.andExpect(status().isOk());
		mvc.perform(post(BASE + "/periodos/2037/exportaciones").with(csrf())
						.contentType(MediaType.APPLICATION_JSON).content("{\"archivos\":[0],\"codificacion\":\"UTF-8\"}"))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.codigo").value("ARAU-403-ROL"));
		mvc.perform(post(BASE + "/fuente-sintetica/2037").with(csrf()))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.codigo").value("ARAU-403-ROL"));
	}

	@Test
	void institucionSolicitadaQueNoCoincideConLaSesionEsProhibida() throws Exception {
		mvc.perform(post(BASE + "/periodos/2038/exportaciones").with(csrf())
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"archivos\":[0],\"codificacion\":\"UTF-8\",\"institucion\":\"INST-OTRA\"}"))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.codigo").value("ARAU-403-INSTITUCION"));
		mvc.perform(post(BASE + "/fuente-sintetica/2038").with(csrf()).param("institucion", "INST-OTRA"))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.codigo").value("ARAU-403-INSTITUCION"));
	}

	private MvcResult enviar(RequestBuilder builder) throws Exception {
		return mvc.perform(builder).andExpect(status().isOk()).andReturn();
	}

	private static int insertados(MvcResult resultado) throws Exception {
		return JsonPath.read(resultado.getResponse().getContentAsString(), "$.registrosInsertados");
	}
}
