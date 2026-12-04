package ar.linsaftw.demo.araucano;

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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * A01 contra PostgreSQL 17 real (Testcontainers, sin H2). Cada prueba usa un periodo propio para aislar datos.
 * MockMvc se construye sin filtros de seguridad: la autorizacion se prueba en acceso (G04), no aqui.
 */
@Testcontainers
@SpringBootTest(properties = {
		"araucano.export.permitir-layout-provisional=true",
		"araucano.sintetico.habilitado=true"
})
class AraucanoIntegrationTest {

	private static final String BASE = "/api/demo/v1/araucano";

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
		mvc = MockMvcBuilders.webAppContextSetup(contexto).build();
	}

	@Test
	void catalogoUpsertEsIdempotente() throws Exception {
		String cuerpo = "{\"nombre\":\"Unidad de prueba\",\"activa\":true}";
		mvc.perform(put(BASE + "/instituciones/UAT01").contentType(MediaType.APPLICATION_JSON).content(cuerpo))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.codigo").value("UAT01"));
		mvc.perform(put(BASE + "/instituciones/UAT01").contentType(MediaType.APPLICATION_JSON).content(cuerpo))
				.andExpect(status().isOk());
		long filas = jdbc.sql("SELECT count(*) FROM araucano_institucion WHERE codigo = 'UAT01'")
				.query((rs, n) -> rs.getLong(1)).single();
		Assertions.assertEquals(1L, filas);
	}

	@Test
	void catalogoRechazaCodigoInvalidoConAccion() throws Exception {
		mvc.perform(put(BASE + "/titulos/TIT-01").contentType(MediaType.APPLICATION_JSON)
						.content("{\"nombre\":\"Titulo\"}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("ARAU-400-CODIGO"))
				.andExpect(jsonPath("$.accion").isNotEmpty());
	}

	@Test
	void sinteticoEsIdempotenteYReiniciable() throws Exception {
		int anio = 2031;
		int primera = insertados(enviar(post(BASE + "/fuente-sintetica/" + anio)));
		Assertions.assertTrue(primera > 0);

		MvcResult segunda = enviar(post(BASE + "/fuente-sintetica/" + anio));
		Assertions.assertEquals(0, insertados(segunda));

		mvc.perform(delete(BASE + "/fuente-sintetica/" + anio))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("ARAU-400-CONFIRMACION"));
		mvc.perform(delete(BASE + "/fuente-sintetica/" + anio).param("confirmar", "BORRAR-SINTETICO-" + anio))
				.andExpect(status().isOk());

		Assertions.assertEquals(primera, insertados(enviar(post(BASE + "/fuente-sintetica/" + anio))));
	}

	@Test
	void exportacionEsIdempotenteYArchivo0ExcluyeAlumnosSinOferta() throws Exception {
		int anio = 2032;
		enviar(post(BASE + "/fuente-sintetica/" + anio));
		String solicitud = "{\"archivos\":[0,1,2,3,13],\"codificacion\":\"UTF-8\"}";

		MvcResult primera = mvc.perform(post(BASE + "/periodos/" + anio + "/exportaciones")
						.contentType(MediaType.APPLICATION_JSON).content(solicitud))
				.andExpect(status().isOk())
				.andReturn();
		MvcResult segunda = mvc.perform(post(BASE + "/periodos/" + anio + "/exportaciones")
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
						+ "WHERE periodo_anio = :anio AND archivo = 1")
				.param("anio", anio)
				.query((rs, n) -> rs.getLong(1)).single();
		Assertions.assertEquals(alumnosConOferta, lineas);
	}

	@Test
	void validacionDevuelveErroresAccionablesYNoPersisteNada() throws Exception {
		int anio = 2034;
		enviar(post(BASE + "/fuente-sintetica/" + anio));
		jdbc.sql("INSERT INTO araucano_fuente_registro (periodo_anio, archivo, alumno_id, seq, tipo, fecha, "
						+ "codigo_actividad) VALUES (:anio, 2, 'ALU-900001', 1, 'PROMOCION', DATE '2035-06-01', 'X1')")
				.param("anio", anio)
				.update();

		mvc.perform(post(BASE + "/periodos/" + anio + "/exportaciones").contentType(MediaType.APPLICATION_JSON)
						.content("{\"archivos\":[2],\"codificacion\":\"UTF-8\"}"))
				.andExpect(status().isUnprocessableContent())
				.andExpect(jsonPath("$.codigo").value("ARAU-422-VALIDACION"))
				.andExpect(jsonPath("$.errores[0].archivo").value(2))
				.andExpect(jsonPath("$.errores[0].campo").value("fecha"))
				.andExpect(jsonPath("$.errores[0].codigo").value("FECHA_FUERA_DE_PERIODO"))
				.andExpect(jsonPath("$.errores[0].accion").isNotEmpty());

		long exportadas = jdbc.sql("SELECT count(*) FROM araucano_exportacion WHERE periodo_anio = :anio")
				.param("anio", anio)
				.query((rs, n) -> rs.getLong(1)).single();
		Assertions.assertEquals(0L, exportadas);
	}

	@Test
	void codificacionRechazaCaracteresNoRepresentablesYUtf8LosAcepta() throws Exception {
		int anio = 2036;
		enviar(post(BASE + "/fuente-sintetica/" + anio));
		jdbc.sql("INSERT INTO araucano_fuente_registro (periodo_anio, archivo, alumno_id, seq, tipo, fecha, "
						+ "codigo_actividad) VALUES (:anio, 2, 'ALU-900002', 1, 'PROMOCION', DATE '2036-05-10', "
						+ "'ÑANDÚ✓')")
				.param("anio", anio)
				.update();

		mvc.perform(post(BASE + "/periodos/" + anio + "/exportaciones").contentType(MediaType.APPLICATION_JSON)
						.content("{\"archivos\":[2],\"codificacion\":\"ISO-8859-1\"}"))
				.andExpect(status().isUnprocessableContent())
				.andExpect(jsonPath("$.errores[0].codigo").value("CARACTER_NO_CODIFICABLE"))
				.andExpect(jsonPath("$.errores[0].campo").value("codigo_actividad"));

		mvc.perform(post(BASE + "/periodos/" + anio + "/exportaciones").contentType(MediaType.APPLICATION_JSON)
						.content("{\"archivos\":[2],\"codificacion\":\"UTF-8\"}"))
				.andExpect(status().isOk());
	}

	@Test
	void periodoFueraDeRangoEsError400Accionable() throws Exception {
		mvc.perform(post(BASE + "/fuente-sintetica/1700"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("ARAU-400-PERIODO"));
	}

	private MvcResult enviar(org.springframework.test.web.servlet.RequestBuilder builder) throws Exception {
		return mvc.perform(builder).andExpect(status().isOk()).andReturn();
	}

	private static int insertados(MvcResult resultado) throws Exception {
		return JsonPath.read(resultado.getResponse().getContentAsString(), "$.registrosInsertados");
	}
}
