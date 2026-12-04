package ar.linsaftw.demo.catalogo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearCarreraRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearMateriaRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearPlanRequest;
import java.time.LocalDate;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

@Import(CatalogoTestDatabase.class)
@SpringBootTest(properties = "catalogo.seed.enabled=false")
@AutoConfigureMockMvc
@WithMockUser(roles = "ADMIN")
class CertificadoIntegrationTest {

	private static final String API = "/api/demo/v1/catalogo/certificados";

	@Autowired
	private MockMvc mvc;

	@Autowired
	private ObjectMapper mapper;

	@Autowired
	private CurriculaService curriculas;

	@Autowired
	private JdbcTemplate jdbc;

	private long planConDosMaterias() {
		String s = String.valueOf(ThreadLocalRandom.current().nextLong(100_000_000L, 999_999_999L));
		long carrera = curriculas.crearCarrera(new CrearCarreraRequest("CE" + s, "Carrera cert", "Titulo cert", 2))
				.id();
		long plan = curriculas.crearPlan(carrera, new CrearPlanRequest("PC" + s, "Plan cert",
				LocalDate.of(2027, 1, 1), Tipos.EstadoPlan.VIGENTE, 192)).id();
		curriculas.crearMateria(plan, new CrearMateriaRequest("MC1" + s, "Materia uno", 1, Tipos.Cuatrimestre.C1,
				Tipos.TipoMateria.OBLIGATORIA, 96));
		curriculas.crearMateria(plan, new CrearMateriaRequest("MC2" + s, "Materia dos", 1, Tipos.Cuatrimestre.C2,
				Tipos.TipoMateria.OPTATIVA, 96));
		return plan;
	}

	@Test
	void emiteYVerificaCertificadoConHashIntegro() throws Exception {
		long plan = planConDosMaterias();
		MvcResult r = mvc.perform(post(API).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
				{"planId":%d,"tipo":"PLAN_DE_ESTUDIOS","legajoSintetico":"DEMO-0001"}
				""".formatted(plan)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.contenido.materias.length()").value(2))
				.andReturn();
		String codigo = mapper.readTree(r.getResponse().getContentAsString()).get("codigoVerificacion").asString();
		assertThat(codigo).hasSize(12);

		mvc.perform(get(API + "/" + codigo + "/verificacion"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.valido").value(true));

		// Alteracion directa en la base: la verificacion debe fallar.
		jdbc.update("update catalogo_certificado set contenido_json = replace(contenido_json, 'Materia uno', "
				+ "'Materia alterada') where codigo_verificacion = ?", codigo);
		mvc.perform(get(API + "/" + codigo + "/verificacion"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.valido").value(false));
	}

	@Test
	void soloAceptaLegajosSinteticos() throws Exception {
		long plan = planConDosMaterias();
		mvc.perform(post(API).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
				{"planId":%d,"tipo":"PLAN_DE_ESTUDIOS","legajoSintetico":"12345678"}
				""".formatted(plan)))
				.andExpect(status().isBadRequest());
	}

	@Test
	void verificacionDeCodigoInexistenteDaNoEncontrado() throws Exception {
		mvc.perform(get(API + "/NOEXISTE00000/verificacion")).andExpect(status().isNotFound());
	}
}
