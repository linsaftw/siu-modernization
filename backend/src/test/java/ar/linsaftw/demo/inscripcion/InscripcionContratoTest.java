package ar.linsaftw.demo.inscripcion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Contrato OpenAPI de /api/demo/v1/inscripcion (contracts/demo-v1.yaml) contra las respuestas reales
 * del controlador sobre PostgreSQL 17. Cada respuesta debe tener exactamente los campos documentados
 * (ni faltantes ni extra), con el tipo, el enum y el patron declarados.
 */
@AutoConfigureMockMvc
class InscripcionContratoTest extends InscripcionPruebaBase {

	private static final String BASE = "/api/demo/v1/inscripcion";
	private static final Pattern NUMERO = Pattern.compile("REC-\\d{4}-\\d{6}");
	private static final ObjectMapper JSON = new ObjectMapper();
	private static final Path CONTRATO = localizarContrato();

	@Autowired
	private MockMvc mvc;

	private static Path localizarContrato() {
		for (String candidata : List.of("../contracts/demo-v1.yaml", "contracts/demo-v1.yaml")) {
			Path p = Path.of(candidata);
			if (Files.isRegularFile(p)) {
				return p;
			}
		}
		throw new IllegalStateException("No se encuentra contracts/demo-v1.yaml desde " + Path.of("").toAbsolutePath());
	}

	private static Map<String, Object> contrato() throws IOException {
		try (InputStream in = Files.newInputStream(CONTRATO)) {
			return mapa(new Yaml().load(in));
		}
	}

	@Test
	void contratoDeclaraCaminosYCamposDeInscripcion() throws Exception {
		Map<String, Object> doc = contrato();
		Map<String, Object> paths = mapa(doc.get("paths"));

		assertThat(paths).containsKeys("/inscripcion/ofertas", "/inscripcion/solicitudes",
				"/inscripcion/solicitudes/{id}/recibos");
		Map<String, Object> post = mapa(mapa(paths.get("/inscripcion/solicitudes")).get("post"));
		assertThat(mapa(post.get("responses"))).containsKeys("201", "202", "400", "404", "409", "422");
		assertThat(lista(post.get("parameters"))).anySatisfy(p -> assertThat(mapa(p))
				.containsEntry("name", "Idempotency-Key").containsEntry("in", "header").containsEntry("required", true));

		Map<String, Object> ofertas = mapa(mapa(paths.get("/inscripcion/ofertas")).get("get"));
		assertThat(lista(ofertas.get("parameters"))).anySatisfy(p -> assertThat(mapa(p)).containsEntry("name", "carreraId"));

		Map<String, Object> peticion = propiedades(esquema(doc, "InscripcionRequest"));
		assertThat(peticion).containsKeys("ofertaId", "carreraId");
	}

	@Test
	void inscripcionConfirmadaRespondeLoQueDeclaraElContrato() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-CTR1", 5, 0, null);
		var quien = alumno(inst, "SYN-CTR1");

		MvcResult res = mvc.perform(post(BASE + "/solicitudes").with(sesionDe(quien)).with(csrf())
				.header("Idempotency-Key", "ctr-1").contentType(MediaType.APPLICATION_JSON)
				.content("{\"ofertaId\":\"OF-CTR1\",\"carreraId\":\"TDS\"}"))
			.andReturn();

		assertThat(res.getResponse().getStatus()).isEqualTo(201);
		Map<String, Object> doc = contrato();
		JsonNode cuerpo = JSON.readTree(res.getResponse().getContentAsString());
		validar("POST /inscripcion/solicitudes 201", esquema(doc, "InscripcionRespuesta"), cuerpo);
		assertThat(cuerpo.get("estado").textValue()).isEqualTo("CONFIRMADA");
		assertThat(cuerpo.get("numeroRecibo").textValue()).matches(NUMERO);
	}

	@Test
	void sinCupoRespondeLoQueDeclaraElContrato202() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-CTR2", 1, 1, null);

		MvcResult res = mvc.perform(post(BASE + "/solicitudes").with(sesionDe(alumno(inst, "SYN-CTR2"))).with(csrf())
				.header("Idempotency-Key", "ctr-2").contentType(MediaType.APPLICATION_JSON)
				.content("{\"ofertaId\":\"OF-CTR2\"}"))
			.andReturn();

		assertThat(res.getResponse().getStatus()).isEqualTo(202);
		JsonNode cuerpo = JSON.readTree(res.getResponse().getContentAsString());
		validar("POST /inscripcion/solicitudes 202", esquema(contrato(), "InscripcionRespuesta"), cuerpo);
		assertThat(cuerpo.get("estado").textValue()).isEqualTo("EN_ESPERA");
		assertThat(cuerpo.get("numeroRecibo").isNull()).isTrue();
	}

	@Test
	void ofertasYRecibosRespondenLoQueDeclaraElContrato() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-CTR3", 5, 0, null);
		var quien = alumno(inst, "SYN-CTR3");
		MvcResult alta = mvc.perform(post(BASE + "/solicitudes").with(sesionDe(quien)).with(csrf())
				.header("Idempotency-Key", "ctr-3").contentType(MediaType.APPLICATION_JSON)
				.content("{\"ofertaId\":\"OF-CTR3\"}"))
			.andReturn();
		String solicitudId = JSON.readTree(alta.getResponse().getContentAsString()).get("solicitudId").textValue();
		Map<String, Object> doc = contrato();

		MvcResult ofertas = mvc.perform(get(BASE + "/ofertas").param("carreraId", "TDS").with(sesionDe(quien)))
			.andReturn();
		assertThat(ofertas.getResponse().getStatus()).isEqualTo(200);
		JsonNode listaOfertas = JSON.readTree(ofertas.getResponse().getContentAsString());
		assertThat(listaOfertas.isArray()).isTrue();
		assertThat(listaOfertas.size()).isGreaterThan(0);
		for (JsonNode oferta : listaOfertas) {
			validar("GET /inscripcion/ofertas item", esquema(doc, "OfertaInscripcion"), oferta);
			assertThat(oferta.get("carreraId").textValue()).isEqualTo("TDS");
		}

		MvcResult otraCarrera = mvc.perform(get(BASE + "/ofertas").param("carreraId", "OTRA").with(sesionDe(quien)))
			.andReturn();
		assertThat(JSON.readTree(otraCarrera.getResponse().getContentAsString()).size()).isZero();

		MvcResult recibos = mvc.perform(get(BASE + "/solicitudes/" + solicitudId + "/recibos").with(sesionDe(quien)))
			.andReturn();
		assertThat(recibos.getResponse().getStatus()).isEqualTo(200);
		JsonNode listaRecibos = JSON.readTree(recibos.getResponse().getContentAsString());
		assertThat(listaRecibos.size()).isGreaterThan(0);
		for (JsonNode recibo : listaRecibos) {
			validar("GET /inscripcion/solicitudes/{id}/recibos item", esquema(doc, "ReciboInscripcion"), recibo);
		}
		assertThat(listaRecibos).anySatisfy(r -> {
			assertThat(r.get("tipo").textValue()).isEqualTo("INSCRIPCION");
			assertThat(r.get("numeroRecibo").textValue()).matches(NUMERO);
		});
	}

	@Test
	void ofertaDeOtraCarreraRespondeProblemaDocumentado422() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-CTR4", 5, 0, null);

		MvcResult res = mvc.perform(post(BASE + "/solicitudes").with(sesionDe(alumno(inst, "SYN-CTR4"))).with(csrf())
				.header("Idempotency-Key", "ctr-4").contentType(MediaType.APPLICATION_JSON)
				.content("{\"ofertaId\":\"OF-CTR4\",\"carreraId\":\"OTRA\"}"))
			.andReturn();

		assertThat(res.getResponse().getStatus()).isEqualTo(422);
		assertThat(res.getResponse().getContentType()).contains("application/problem+json");
		JsonNode problema = JSON.readTree(res.getResponse().getContentAsString());
		validar("POST /inscripcion/solicitudes 422", esquema(contrato(), "ProblemaInscripcion"), problema);
		assertThat(problema.get("codigo").textValue()).isEqualTo("oferta_de_otra_carrera");
	}

	private static RequestPostProcessor sesionDe(IdentidadAlumno quien) {
		return authentication(new UsernamePasswordAuthenticationToken(quien, "n/a",
				List.of(new SimpleGrantedAuthority("ROLE_ALUMNO"))));
	}

	// ---- Validador minimo del subconjunto de OpenAPI usado en demo-v1.yaml ------------------------

	private static Map<String, Object> esquema(Map<String, Object> doc, String nombre) {
		Map<String, Object> schemas = mapa(mapa(doc.get("components")).get("schemas"));
		assertThat(schemas).as("esquema " + nombre).containsKey(nombre);
		return mapa(schemas.get(nombre));
	}

	private static Map<String, Object> propiedades(Map<String, Object> esquema) {
		return mapa(esquema.getOrDefault("properties", Map.of()));
	}

	/** Campos exactos: ni faltantes ni extra; tipo, enum, patron, formato y nullable segun el contrato. */
	private static void validar(String ruta, Map<String, Object> esquema, JsonNode nodo) {
		assertThat(nodo.isObject()).as(ruta + ": debe ser objeto JSON").isTrue();
		Map<String, Object> props = propiedades(esquema);
		List<String> requeridas = new ArrayList<>();
		for (Object r : lista(esquema.getOrDefault("required", List.of()))) {
			requeridas.add((String) r);
		}
		for (String req : requeridas) {
			assertThat(nodo.has(req)).as(ruta + ": falta el campo requerido " + req).isTrue();
		}
		for (var campo : nodo.properties()) {
			String nombre = campo.getKey();
			assertThat(props).as(ruta + ": campo no documentado " + nombre).containsKey(nombre);
			Map<String, Object> def = mapa(props.get(nombre));
			JsonNode valor = campo.getValue();
			if (valor.isNull()) {
				assertThat(Boolean.TRUE.equals(def.get("nullable"))).as(ruta + ": " + nombre + " no admite null").isTrue();
				continue;
			}
			String tipo = (String) def.get("type");
			if (tipo != null) {
				boolean ok = switch (tipo) {
					case "string" -> valor.isString();
					case "integer" -> valor.isIntegralNumber();
					case "boolean" -> valor.isBoolean();
					case "array" -> valor.isArray();
					case "object" -> valor.isObject();
					default -> true;
				};
				assertThat(ok).as(ruta + ": " + nombre + " debe ser " + tipo + " y es " + valor).isTrue();
			}
			if (def.get("enum") != null) {
				assertThat(lista(def.get("enum"))).as(ruta + ": " + nombre + " fuera de enum").contains(valor.textValue());
			}
			if (def.get("pattern") != null && valor.isString()) {
				assertThat(valor.textValue()).as(ruta + ": " + nombre + " no cumple el patron").matches((String) def.get("pattern"));
			}
			if ("uuid".equals(def.get("format"))) {
				assertThat(UUID.fromString(valor.textValue())).isNotNull();
			}
		}
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> mapa(Object o) {
		return o == null ? Map.of() : (Map<String, Object>) o;
	}

	@SuppressWarnings("unchecked")
	private static List<Object> lista(Object o) {
		return o == null ? List.of() : (List<Object>) o;
	}

}
