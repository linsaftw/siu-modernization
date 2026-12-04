package ar.linsaftw.demo.catalogo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;

/**
 * GET /catalogo/docentes/me/comisiones sobre PostgreSQL 17 real con el seed demo. El docente ve solo las
 * comisiones de su usuario; el rol debe ser DOCENTE.
 */
@Import(CatalogoTestDatabase.class)
@SpringBootTest(properties = "catalogo.seed.enabled=true")
@AutoConfigureMockMvc
class CatalogoDocenteComisionesIntegracionTest {

	private static final String RUTA = "/api/demo/v1/catalogo/docentes/me/comisiones";

	@Autowired
	private MockMvc mvc;

	@Autowired
	private JdbcClient jdbc;

	@Test
	void docenteVeSoloSusComisionesConCamposDeOferta() throws Exception {
		long delTitular = jdbc.sql("SELECT COUNT(*) FROM catalogo_comision WHERE docente_usuario = 'docente.a'")
				.query(Long.class).single();
		assertThat(delTitular).isPositive();

		mvc.perform(get(RUTA).with(authentication(sesion("docente.a", "ROLE_DOCENTE"))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.comisiones.length()").value((int) delTitular))
				.andExpect(jsonPath("$.comisiones[0].id").isNotEmpty())
				.andExpect(jsonPath("$.comisiones[0].materia").isNotEmpty())
				.andExpect(jsonPath("$.comisiones[0].turno").isNotEmpty())
				.andExpect(jsonPath("$.comisiones[0].cupo").isNumber())
				.andExpect(jsonPath("$.comisiones[0].inscriptos").isNumber())
				.andExpect(jsonPath("$.comisiones[0].correlativas").isArray());
	}

	@Test
	void docenteSinComisionesRecibeListaVacia() throws Exception {
		mvc.perform(get(RUTA).with(authentication(sesion("docente.sin-oferta", "ROLE_DOCENTE"))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.comisiones.length()").value(0));
	}

	@Test
	void rolNoDocenteRecibeProhibido() throws Exception {
		mvc.perform(get(RUTA).with(authentication(sesion("alumno.a", "ROLE_ALUMNO"))))
				.andExpect(status().isForbidden());
		mvc.perform(get(RUTA).with(authentication(sesion("admin.a", "ROLE_ADMIN"))))
				.andExpect(status().isForbidden());
	}

	private static Authentication sesion(String usuario, String rol) {
		return new UsernamePasswordAuthenticationToken(usuario, "no-usado",
				List.of(new SimpleGrantedAuthority(rol)));
	}
}
