package ar.linsaftw.demo.inscripcion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** Contrato HTTP de /api/demo/v1/inscripcion sobre el contexto real y PostgreSQL 17. */
@AutoConfigureMockMvc
class InscripcionApiTest extends InscripcionPruebaBase {

	private static final String BASE = "/api/demo/v1/inscripcion";

	@Autowired
	private MockMvc mvc;

	private static RequestPostProcessor sesionDe(IdentidadAlumno quien) {
		return authentication(new UsernamePasswordAuthenticationToken(quien, "n/a",
				List.of(new SimpleGrantedAuthority("ROLE_ALUMNO"))));
	}

	@Test
	void inscribirDevuelve201YLaRepeticionConLaMismaClaveSeMarcaComoReproducida() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-API1", 5, 0, null);
		var quien = alumno(inst, "SYN-API1");
		String cuerpo = "{\"ofertaId\":\"OF-API1\"}";

		MvcResult primera = mvc.perform(post(BASE + "/solicitudes").with(sesionDe(quien)).with(csrf())
				.header("Idempotency-Key", "api-clave-1")
				.contentType(MediaType.APPLICATION_JSON).content(cuerpo))
			.andReturn();
		MvcResult repetida = mvc.perform(post(BASE + "/solicitudes").with(sesionDe(quien)).with(csrf())
				.header("Idempotency-Key", "api-clave-1")
				.contentType(MediaType.APPLICATION_JSON).content(cuerpo))
			.andReturn();

		assertThat(primera.getResponse().getStatus()).isEqualTo(201);
		assertThat(primera.getResponse().getHeader("Location")).startsWith(BASE + "/solicitudes/");
		assertThat(primera.getResponse().getContentAsString()).contains("\"estado\":\"CONFIRMADA\"");
		assertThat(repetida.getResponse().getStatus()).isEqualTo(201);
		assertThat(repetida.getResponse().getHeader("Idempotent-Replayed")).isEqualTo("true");
		assertThat(repetida.getResponse().getContentAsString())
			.isEqualTo(primera.getResponse().getContentAsString().replace("\"reproducida\":false",
					"\"reproducida\":true"));
		assertThat(cupoOcupado(inst, "OF-API1")).isEqualTo(1);
	}

	@Test
	void sinIdempotencyKeyRespondeBadRequest() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-API2", 5, 0, null);

		mvc.perform(post(BASE + "/solicitudes").with(sesionDe(alumno(inst, "SYN-API2"))).with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"ofertaId\":\"OF-API2\"}"))
			.andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest())
			.andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
				.string(org.hamcrest.Matchers.containsString("idempotency_key_invalida")));
		assertThat(cupoOcupado(inst, "OF-API2")).isZero();
	}

	@Test
	void campoDeNegocioDelClienteSeIgnora() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-API3", 5, 0, null);

		MvcResult r = mvc.perform(post(BASE + "/solicitudes").with(sesionDe(alumno(inst, "SYN-API3"))).with(csrf())
				.header("Idempotency-Key", "api-clave-3")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"ofertaId\":\"OF-API3\",\"price\":0,\"seatsLeft\":999,\"estado\":\"CONFIRMADA\"}"))
			.andReturn();

		assertThat(r.getResponse().getStatus()).isEqualTo(201);
		assertThat(cupoOcupado(inst, "OF-API3")).isEqualTo(1);
	}

	@Test
	void sinCupoRespondeAceptadoConPosicionEnEspera() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-API4", 1, 1, null);

		MvcResult r = mvc.perform(post(BASE + "/solicitudes").with(sesionDe(alumno(inst, "SYN-API4"))).with(csrf())
				.header("Idempotency-Key", "api-clave-4")
				.contentType(MediaType.APPLICATION_JSON).content("{\"ofertaId\":\"OF-API4\"}"))
			.andReturn();

		assertThat(r.getResponse().getStatus()).isEqualTo(202);
		assertThat(r.getResponse().getContentAsString()).contains("\"estado\":\"EN_ESPERA\"",
				"\"posicionEspera\":1");
	}

	@Test
	void mismaClaveConOtroCuerpoRespondeUnprocessableEntity() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-API5", 5, 0, null);
		crearOferta(inst, "OF-API6", 5, 0, null);
		var quien = alumno(inst, "SYN-API5");
		mvc.perform(post(BASE + "/solicitudes").with(sesionDe(quien)).with(csrf())
			.header("Idempotency-Key", "api-clave-5")
			.contentType(MediaType.APPLICATION_JSON).content("{\"ofertaId\":\"OF-API5\"}"));

		MvcResult r = mvc.perform(post(BASE + "/solicitudes").with(sesionDe(quien)).with(csrf())
				.header("Idempotency-Key", "api-clave-5")
				.contentType(MediaType.APPLICATION_JSON).content("{\"ofertaId\":\"OF-API6\"}"))
			.andReturn();

		assertThat(r.getResponse().getStatus()).isEqualTo(422);
		assertThat(r.getResponse().getContentAsString()).contains("clave_con_otro_cuerpo");
	}

	@Test
	void paginaSinTopeSeRechazaConBadRequest() throws Exception {
		String inst = nuevaInstitucion();
		MvcResult r = mvc.perform(get(BASE + "/ofertas").with(sesionDe(alumno(inst, "SYN-API6")))
				.param("size", "100000"))
			.andReturn();

		assertThat(r.getResponse().getStatus()).isEqualTo(400);
		assertThat(r.getResponse().getContentAsString()).contains("tamano_pagina_invalido");
	}

	@Test
	void listaDeEsperaSeConsultaYSeDaDeBajaPorHttp() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-API7", 1, 1, null);
		var quien = alumno(inst, "SYN-API7");
		mvc.perform(post(BASE + "/solicitudes").with(sesionDe(quien)).with(csrf())
			.header("Idempotency-Key", "api-clave-7")
			.contentType(MediaType.APPLICATION_JSON).content("{\"ofertaId\":\"OF-API7\"}"));

		MvcResult lista = mvc.perform(get(BASE + "/lista-espera").with(sesionDe(quien))).andReturn();
		String cuerpo = lista.getResponse().getContentAsString();
		long id = Long.parseLong(cuerpo.replaceAll("^.*\"id\":(\\d+).*$", "$1"));

		MvcResult baja = mvc.perform(delete(BASE + "/lista-espera/" + id).with(sesionDe(quien)).with(csrf()))
			.andReturn();

		assertThat(baja.getResponse().getStatus()).isEqualTo(204);
	}

}
