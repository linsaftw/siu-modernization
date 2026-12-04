package ar.linsaftw.demo.notas;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import org.springframework.test.context.TestPropertySource;

/**
 * GET /notas/comisiones/{id}/acta contra PostgreSQL 17 real. Usa el catalogo demo (seeder habilitado) para
 * la asignacion docente-comision (catalogo_comision.docente_usuario = docente.a) y la tabla de inscripciones
 * para los seudonimos de alumno.
 */
@TestPropertySource(properties = "catalogo.seed.enabled=true")
class NotasActaComisionIntegracionTest extends NotasIntegracionBase {

	private static final String BASE = "/api/demo/v1/notas";
	private static final String DOCENTE_TITULAR = "docente.a";

	@Test
	void actaPorComisionRespetaRolYAsignacionYExponeSeudonimos() throws Exception {
		String comision = jdbc.queryForObject("""
				SELECT id::text FROM catalogo_comision WHERE docente_usuario = ? ORDER BY id LIMIT 1
				""", String.class, DOCENTE_TITULAR);
		assertNotNull(comision, "El seed demo debe asignar comisiones a docente.a");
		String otraComision = jdbc.queryForObject("""
				SELECT id::text FROM catalogo_comision WHERE docente_usuario IS DISTINCT FROM ? ORDER BY id LIMIT 1
				""", String.class, DOCENTE_TITULAR);

		Authentication admin = sesion("admin-a", INSTITUCION_A, "ADMIN");
		Authentication docente = sesion(DOCENTE_TITULAR, INSTITUCION_A, "DOCENTE");
		Authentication docenteAjeno = sesion("docente-b", INSTITUCION_A, "DOCENTE");
		Authentication alumno = sesion("alumno.a", INSTITUCION_A, "ALUMNO");

		String inscripcion = UUID.randomUUID().toString();
		registrarInscripcion(inscripcion, "alumno.a", comision);
		String escala = crearEscala(admin, "Escala-acta-comision", 2);
		String acta = crearActa(admin, escala, comision, inscripcion);

		// Docente titular: ve su acta, con escala numerica y seudonimo de alumno; sin nota cargada aun.
		get(BASE + "/comisiones/" + comision + "/acta", docente)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.actaId").value(acta))
				.andExpect(jsonPath("$.estado").value("abierta"))
				.andExpect(jsonPath("$.escala.decimales").value(2))
				.andExpect(jsonPath("$.escala.notaAprobacion").value(4.0))
				.andExpect(jsonPath("$.alumnos[0].inscripcionId").value(inscripcion))
				.andExpect(jsonPath("$.alumnos[0].legajoSintetico").value("alumno.a"))
				.andExpect(jsonPath("$.alumnos[0].calificacion").value(nullValue()));

		put(BASE + "/actas/" + acta + "/calificaciones/" + inscripcion, docente, "{\"valor\":\"7.5\"}")
				.andExpect(status().isOk());
		get(BASE + "/comisiones/" + comision + "/acta", docente)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.alumnos[0].calificacion").value("7.50"));

		// Docente sin asignacion sobre la misma comision: 403, sin filtrar datos.
		get(BASE + "/comisiones/" + comision + "/acta", docenteAjeno)
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.codigo").value("COMISION_NO_ASIGNADA"));

		// Admin ve cualquier comision de su institucion, aunque no sea la del docente titular.
		String actaAjena = crearActa(admin, escala, otraComision, "INS-ADMIN-" + UUID.randomUUID());
		get(BASE + "/comisiones/" + otraComision + "/acta", admin)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.actaId").value(actaAjena))
				.andExpect(jsonPath("$.alumnos[0].legajoSintetico").value(org.hamcrest.Matchers.startsWith("INS-ADMIN-")));
		// Sin acta para una comision: 404 explicito.
		get(BASE + "/comisiones/999999999/acta", admin)
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.codigo").value("ACTA_NO_ENCONTRADA"));

		// Periodo sin acta: 404 explicito, no se devuelve el acta de otro periodo.
		get(BASE + "/comisiones/" + comision + "/acta?periodo=2030-2", docente)
				.andExpect(status().isNotFound());

		// Alumno: rol no permitido.
		get(BASE + "/comisiones/" + comision + "/acta", alumno)
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.codigo").value("ROL_NO_PERMITIDO"));
	}

	/** Solicitud confirmada del alumno en la oferta (comision) del tenant: alimenta el seudonimo. */
	private void registrarInscripcion(String inscripcionId, String alumno, String comision) {
		jdbc.update("""
				INSERT INTO inscripcion_oferta (institucion_id, oferta_id, codigo, nombre, cupo_total, cupo_ocupado, abierta)
				VALUES (?, ?, ?, ?, 40, 1, true)
				""", INSTITUCION_A.toString(), comision, "COM-" + comision, "Oferta sintetica de prueba");
		jdbc.update("""
				INSERT INTO inscripcion_solicitud (id, institucion_id, alumno_id, oferta_id, estado, origen, creada_at)
				VALUES (CAST(? AS uuid), ?, ?, ?, 'CONFIRMADA', 'DIRECTA', now())
				""", inscripcionId, INSTITUCION_A.toString(), alumno, comision);
	}
}
