package ar.linsaftw.demo.catalogo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Import(CatalogoTestDatabase.class)
@SpringBootTest(properties = "catalogo.seed.enabled=false")
@AutoConfigureMockMvc
@WithMockUser(roles = "ADMIN")
class CurriculaIntegrationTest {

	private static final String API = "/api/demo/v1/catalogo";

	@Autowired
	private MockMvc mvc;

	@Autowired
	private ObjectMapper mapper;

	private static String sufijo() {
		return String.valueOf(ThreadLocalRandom.current().nextLong(100_000_000L, 999_999_999L));
	}

	private long crearCarrera(String codigo) throws Exception {
		MvcResult r = mvc.perform(post(API + "/carreras").with(csrf()).contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"codigo":"%s","nombre":"Carrera de prueba","tituloOtorgado":"Titulo de prueba","duracionAnios":3}
						""".formatted(codigo)))
				.andExpect(status().isCreated()).andReturn();
		return mapper.readTree(r.getResponse().getContentAsString()).get("id").asLong();
	}

	private long crearPlan(long carreraId) throws Exception {
		MvcResult r = mvc.perform(post(API + "/carreras/" + carreraId + "/planes").with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("""
						{"codigo":"PE-T","descripcion":"Plan de prueba","vigenteDesde":"2027-01-01",
						 "estado":"VIGENTE","cargaHorariaTotal":500}
						"""))
				.andExpect(status().isCreated()).andReturn();
		return mapper.readTree(r.getResponse().getContentAsString()).get("id").asLong();
	}

	private long crearMateria(long planId, String codigo, String cuatri) throws Exception {
		MvcResult r = mvc.perform(post(API + "/planes/" + planId + "/materias").with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("""
						{"codigo":"%s","nombre":"Materia %s","anio":1,"cuatrimestre":"%s",
						 "tipo":"OBLIGATORIA","cargaHoraria":96}
						""".formatted(codigo, codigo, cuatri)))
				.andExpect(status().isCreated()).andReturn();
		return mapper.readTree(r.getResponse().getContentAsString()).get("id").asLong();
	}

	private JsonNode correlar(long planId, long materiaId, long requiereId, String tipo) throws Exception {
		return mapper.readTree(mvc.perform(post(API + "/planes/" + planId + "/correlativas").with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("""
						{"materiaId":%d,"requiereMateriaId":%d,"tipo":"%s"}
						""".formatted(materiaId, requiereId, tipo)))
				.andReturn().getResponse().getContentAsString());
	}

	@Test
	void creaCarreraPlanMateriasYListaSinDuplicar() throws Exception {
		String codigo = "C" + sufijo();
		long carreraId = crearCarrera(codigo);
		long planId = crearPlan(carreraId);
		crearMateria(planId, "M1", "C1");

		mvc.perform(post(API + "/carreras").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
				{"codigo":"%s","nombre":"Otra","tituloOtorgado":"Otro","duracionAnios":2}
				""".formatted(codigo)))
				.andExpect(status().isConflict());

		mvc.perform(get(API + "/planes/" + planId + "/materias")).andExpect(status().isOk())
				.andExpect(jsonPath("$[0].codigo").value("M1"));
	}

	@Test
	void rechazaCicloDeCorrelatividades() throws Exception {
		long planId = crearPlan(crearCarrera("C" + sufijo()));
		long a = crearMateria(planId, "A", "C1");
		long b = crearMateria(planId, "B", "C2");
		long c = crearMateria(planId, "C", "C2");

		assertThat(correlar(planId, b, a, "REGULAR").get("id").asLong()).isPositive();
		assertThat(correlar(planId, c, b, "APROBADA").get("id").asLong()).isPositive();

		mvc.perform(post(API + "/planes/" + planId + "/correlativas").with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"materiaId":%d,"requiereMateriaId":%d,"tipo":"REGULAR"}
						""".formatted(a, c)))
				.andExpect(status().isUnprocessableContent())
				.andExpect(jsonPath("$.title").value("Regla de negocio"));
	}

	@Test
	void rechazaCorrelativaEntrePlanesYAutorreferencia() throws Exception {
		long carreraId = crearCarrera("C" + sufijo());
		long planA = crearPlan(carreraId);
		long m1 = crearMateria(planA, "X1", "C1");
		long m2 = crearMateria(planA, "X2", "C1");

		mvc.perform(post(API + "/planes/" + planA + "/correlativas").with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"materiaId":%d,"requiereMateriaId":%d,"tipo":"REGULAR"}
						""".formatted(m1, m1)))
				.andExpect(status().isBadRequest());

		long otroPlan = crearOtroPlan(carreraId);
		long extranjera = crearMateria(otroPlan, "X3", "C1");
		mvc.perform(post(API + "/planes/" + planA + "/correlativas").with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"materiaId":%d,"requiereMateriaId":%d,"tipo":"APROBADA"}
						""".formatted(m2, extranjera)))
				.andExpect(status().isUnprocessableContent());
	}

	private long crearOtroPlan(long carreraId) throws Exception {
		MvcResult r = mvc.perform(post(API + "/carreras/" + carreraId + "/planes").with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("""
						{"codigo":"PE-OTRO","descripcion":"Otro plan","vigenteDesde":"2027-01-01",
						 "estado":"BORRADOR","cargaHorariaTotal":0}
						"""))
				.andExpect(status().isCreated()).andReturn();
		return mapper.readTree(r.getResponse().getContentAsString()).get("id").asLong();
	}

	@Test
	void evaluaCorrelatividadesRegularYAprobada() throws Exception {
		long planId = crearPlan(crearCarrera("C" + sufijo()));
		long base = crearMateria(planId, "BASE", "C1");
		long regular = crearMateria(planId, "REG", "C2");
		long objetivo = crearMateria(planId, "OBJ", "C2");
		correlar(planId, regular, base, "REGULAR");
		correlar(planId, objetivo, regular, "REGULAR");
		correlar(planId, objetivo, base, "APROBADA");

		// Sin nada: faltan ambas.
		mvc.perform(post(API + "/planes/" + planId + "/evaluacion-cursada").with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"materiaId":%d,"regulares":[],"aprobadas":[]}
						""".formatted(objetivo)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.puedeCursar").value(false))
				.andExpect(jsonPath("$.faltantes.length()").value(2));

		// Regular en REG y aprobada en BASE: cumple ambas (REGULAR acepta regularidad o aprobacion de REG).
		mvc.perform(post(API + "/planes/" + planId + "/evaluacion-cursada").with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"materiaId":%d,"regulares":[%d],"aprobadas":[%d]}
						""".formatted(objetivo, regular, base)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.puedeCursar").value(true))
				.andExpect(jsonPath("$.faltantes.length()").value(0));

		// Regular en BASE no alcanza para la APROBADA.
		mvc.perform(post(API + "/planes/" + planId + "/evaluacion-cursada").with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"materiaId":%d,"regulares":[%d,%d],"aprobadas":[]}
						""".formatted(objetivo, regular, base)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.puedeCursar").value(false))
				.andExpect(jsonPath("$.faltantes[0].motivo").value("REQUIERE_APROBADA"));
	}

	@Test
	void validaEntradasDeCarrera() throws Exception {
		mvc.perform(post(API + "/carreras").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
				{"codigo":"","nombre":"x","tituloOtorgado":"y","duracionAnios":0}
				"""))
				.andExpect(status().isBadRequest());
	}
}
