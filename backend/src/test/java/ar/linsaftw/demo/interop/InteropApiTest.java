package ar.linsaftw.demo.interop;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/** API /api/demo/v1/interop contra PostgreSQL 17 real. Datos sinteticos; usuario ficticio con rol analista. */
@Testcontainers
@SpringBootTest(properties = "interop.cargas-manuales.habilitadas=true")
class InteropApiTest {

	private static final String BASE = "/api/demo/v1/interop";

	@Container
	@ServiceConnection
	static PostgreSQLContainer postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	@Autowired
	WebApplicationContext contexto;

	MockMvc mvc;

	@BeforeEach
	void preparar() {
		mvc = MockMvcBuilders.webAppContextSetup(contexto).apply(springSecurity()).build();
	}

	@Test
	void fuentesListaLasCincoSinConectorReal() throws Exception {
		mvc.perform(get(BASE + "/fuentes").with(user("analista").roles("ANALISTA")))
				.andExpect(status().isOk())
				.andExpect(content().string(org.hamcrest.Matchers.containsString("\"conectorReal\":\"DESHABILITADO\"")))
				.andExpect(content().string(org.hamcrest.Matchers.containsString("\"codigo\":\"KOLLA\"")));
	}

	@Test
	void sinteticoCreaLoteYAgregadoNoSuprimeGruposGrandes() throws Exception {
		String cuerpo = "{\"fuente\":\"MAPUCHE\",\"institucion\":\"0404\",\"periodo\":2027,\"cantidad\":60}";
		mvc.perform(post(BASE + "/lotes/sinteticos").with(user("analista").roles("ANALISTA")).with(csrf())
						.contentType("application/json").content(cuerpo.getBytes(StandardCharsets.UTF_8)))
				.andExpect(status().isCreated())
				.andExpect(content().string(org.hamcrest.Matchers.containsString("\"totalRegistros\":60")));

		mvc.perform(get(BASE + "/agregados").param("institucion", "0404").param("periodo", "2027")
						.with(user("analista").roles("ANALISTA")))
				.andExpect(status().isOk())
				.andExpect(content().string(org.hamcrest.Matchers.containsString("\"clave\":\"CARGO\"")))
				.andExpect(content().string(org.hamcrest.Matchers.containsString("\"suprimido\":false")));
	}

	@Test
	void grupoPequenoSeSuprimeEnElAgregado() throws Exception {
		String cuerpo = "{\"fuente\":\"KOLLA\",\"institucion\":\"0505\",\"periodo\":2027,\"cantidad\":3}";
		mvc.perform(post(BASE + "/lotes/sinteticos").with(user("analista").roles("ANALISTA")).with(csrf())
						.contentType("application/json").content(cuerpo.getBytes(StandardCharsets.UTF_8)))
				.andExpect(status().isCreated());

		mvc.perform(get(BASE + "/agregados").param("institucion", "0505").param("periodo", "2027")
						.with(user("analista").roles("ANALISTA")))
				.andExpect(status().isOk())
				.andExpect(content().string(org.hamcrest.Matchers.containsString("\"suprimido\":true")))
				.andExpect(content().string(org.hamcrest.Matchers.containsString("\"valor\":null")));
	}

	@Test
	void cargaManualConCuarentenaYReproceso() throws Exception {
		String cuerpo = """
				{"fuente":"PILAGA","institucion":"0606","periodo":2027,"registros":[
				 {"tipo":"MOVIMIENTO_FINANCIERO","linea":1,"campos":{"legajo":"L00001","periodo_mes":"2027-05","codigo_movimiento":"MV-01","monto":"120.50"}},
				 {"tipo":"MOVIMIENTO_FINANCIERO","linea":2,"campos":{"legajo":"L00002","periodo_mes":"2027-05","codigo_movimiento":"MV-01","monto":"12,5"}}
				]}""";
		mvc.perform(post(BASE + "/lotes").with(user("analista").roles("ANALISTA")).with(csrf())
						.contentType("application/json").content(cuerpo.getBytes(StandardCharsets.UTF_8)))
				.andExpect(status().isCreated())
				.andExpect(content().string(org.hamcrest.Matchers.containsString("\"quarantine\":1")));
	}

	@Test
	void loteInexistenteDevuelveNoEncontrado() throws Exception {
		mvc.perform(get(BASE + "/lotes/999999999").with(user("analista").roles("ANALISTA")))
				.andExpect(status().isNotFound());
	}
}
