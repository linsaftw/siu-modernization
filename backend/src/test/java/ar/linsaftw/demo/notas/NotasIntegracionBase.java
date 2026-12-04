package ar.linsaftw.demo.notas;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Base de integracion del modulo notas: PostgreSQL 17 real (Testcontainers), Flyway V500 aplicado,
 * MockMvc con Spring Security. Datos sinteticos; ninguna base en memoria.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
abstract class NotasIntegracionBase {

	static final UUID INSTITUCION_A = UUID.fromString("0a000000-0000-4000-8000-00000000000a");
	static final UUID INSTITUCION_B = UUID.fromString("0b000000-0000-4000-8000-00000000000b");

	@Container
	static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	@DynamicPropertySource
	static void configurarBaseDeDatos(DynamicPropertyRegistry registro) {
		registro.add("spring.datasource.url", POSTGRES::getJdbcUrl);
		registro.add("spring.datasource.username", POSTGRES::getUsername);
		registro.add("spring.datasource.password", POSTGRES::getPassword);
	}

	@Autowired
	protected MockMvc mvc;

	@Autowired
	protected JdbcTemplate jdbc;

	private static final Pattern ID = Pattern.compile("\"id\":\"([0-9a-f-]{36})\"");

	protected static Authentication sesion(String usuario, UUID institucion, String... roles) {
		List<GrantedAuthority> autoridades = new ArrayList<>();
		for (String rol : roles) {
			autoridades.add(new SimpleGrantedAuthority("ROLE_" + rol));
		}
		autoridades.add(new SimpleGrantedAuthority("INSTITUCION_" + institucion));
		return new UsernamePasswordAuthenticationToken(usuario, "no-usado", autoridades);
	}

	protected static String extraerId(String json) {
		Matcher m = ID.matcher(json);
		assertTrue(m.find(), "La respuesta no contiene id: " + json);
		return m.group(1);
	}

	protected ResultActions enviar(String metodo, String url, Authentication sesion, String cuerpo)
			throws Exception {
		var peticion = switch (metodo) {
			case "POST" -> MockMvcRequestBuilders.post(url);
			case "PUT" -> MockMvcRequestBuilders.put(url);
			default -> throw new IllegalArgumentException(metodo);
		};
		var conSeguridad = peticion.with(csrf()).with(authentication(sesion));
		if (cuerpo != null) {
			conSeguridad = conSeguridad.contentType(MediaType.APPLICATION_JSON).content(cuerpo);
		}
		return mvc.perform(conSeguridad);
	}

	protected ResultActions post(String url, Authentication sesion, String cuerpo) throws Exception {
		return enviar("POST", url, sesion, cuerpo);
	}

	protected ResultActions put(String url, Authentication sesion, String cuerpo) throws Exception {
		return enviar("PUT", url, sesion, cuerpo);
	}

	protected ResultActions get(String url, Authentication sesion) throws Exception {
		return mvc.perform(MockMvcRequestBuilders.get(url).with(authentication(sesion)));
	}

	/** Escala 0-10 con {@code decimales} y aprobacion 4. */
	protected String crearEscala(Authentication admin, String nombre, int decimales) throws Exception {
		String cuerpo = """
				{"nombre":"%s","minimo":0,"maximo":10,"decimales":%d,"notaAprobacion":4}
				""".formatted(nombre, decimales);
		String respuesta = post("/api/demo/v1/notas/escalas", admin, cuerpo).andReturn().getResponse()
				.getContentAsString();
		return extraerId(respuesta);
	}

	protected String crearActa(Authentication docente, String escalaId, String comision, String... inscripciones)
			throws Exception {
		StringBuilder lista = new StringBuilder();
		for (String inscripcion : inscripciones) {
			if (!lista.isEmpty()) {
				lista.append(',');
			}
			lista.append('"').append(inscripcion).append('"');
		}
		String cuerpo = """
				{"comisionId":"%s","periodo":"2026-1","escalaId":"%s","inscripcionIds":[%s]}
				""".formatted(comision, escalaId, lista);
		String respuesta = post("/api/demo/v1/notas/actas", docente, cuerpo).andReturn().getResponse()
				.getContentAsString();
		return extraerId(respuesta);
	}
}
