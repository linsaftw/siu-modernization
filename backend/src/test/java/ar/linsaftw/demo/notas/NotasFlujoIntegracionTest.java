package ar.linsaftw.demo.notas;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;
import org.springframework.security.core.Authentication;

/** Flujos completos de notas y actas contra PostgreSQL 17 real. */
class NotasFlujoIntegracionTest extends NotasIntegracionBase {

	private static final String BASE = "/api/demo/v1/notas";

	@Test
	void flujoCompletoCargaCierreExportacionEHistorial() throws Exception {
		Authentication admin = sesion("admin-a", INSTITUCION_A, "ADMIN");
		Authentication docente = sesion("docente-a", INSTITUCION_A, "DOCENTE");
		String escala = crearEscala(admin, "Num-0-10-1dec", 1);
		String acta = crearActa(docente, escala, "COM-101", "INS-001", "INS-002", "INS-003");

		put(BASE + "/actas/" + acta + "/calificaciones/INS-001", docente, "{\"valor\":\"7,5\"}")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.valorFormateado").value("7,5"))
				.andExpect(jsonPath("$.aprobado").value(true));
		put(BASE + "/actas/" + acta + "/calificaciones/INS-002", docente, "{\"ausente\":true}")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.ausente").value(true));

		post(BASE + "/actas/" + acta + "/cierre", docente, null)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.codigo").value("ACTA_INCOMPLETA"));

		put(BASE + "/actas/" + acta + "/calificaciones/INS-003", docente, "{\"valor\":\"3.0\"}")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.aprobado").value(false));

		post(BASE + "/actas/" + acta + "/cierre", docente, null)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.estado").value("CERRADA"))
				.andExpect(jsonPath("$.pendientes").value(0));

		put(BASE + "/actas/" + acta + "/calificaciones/INS-001", docente, "{\"valor\":\"8\"}")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.codigo").value("ACTA_CERRADA"));

		String csvComa = get(BASE + "/actas/" + acta + "/exportacion?decimal=coma", docente)
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
		assertTrue(csvComa.contains("INS-001;7,5;CALIFICADA"), csvComa);
		assertTrue(csvComa.contains("INS-002;;AUSENTE"), csvComa);
		assertTrue(csvComa.contains("INS-003;3,0;CALIFICADA"), csvComa);

		String csvPunto = get(BASE + "/actas/" + acta + "/exportacion?decimal=punto", docente)
				.andReturn().getResponse().getContentAsString();
		assertTrue(csvPunto.contains("INS-001,7.5,CALIFICADA"), csvPunto);

		String historial = get(BASE + "/actas/" + acta + "/historial", docente)
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
		assertTrue(historial.contains("ACTA_CREADA"), historial);
		assertTrue(historial.contains("NOTA_CARGADA"), historial);
		assertTrue(historial.contains("ACTA_CERRADA"), historial);
	}

	@Test
	void escalaInvalidaSeRechaza() throws Exception {
		Authentication admin = sesion("admin-a", INSTITUCION_A, "ADMIN");
		post(BASE + "/escalas", admin,
				"{\"nombre\":\"Mala\",\"minimo\":0,\"maximo\":10,\"decimales\":1,\"notaAprobacion\":11}")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("ESCALA_INVALIDA"));
	}

	@Test
	void otroTenantRecibeNoEncontradoYNadaCambia() throws Exception {
		Authentication adminA = sesion("admin-a", INSTITUCION_A, "ADMIN");
		Authentication docenteA = sesion("docente-a", INSTITUCION_A, "DOCENTE");
		Authentication docenteB = sesion("docente-b", INSTITUCION_B, "DOCENTE");
		String escala = crearEscala(adminA, "Tenant-A", 1);
		String acta = crearActa(docenteA, escala, "COM-tenant", "INS-T1");

		get(BASE + "/actas/" + acta, docenteB)
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.codigo").value("ACTA_NO_ENCONTRADA"));
		put(BASE + "/actas/" + acta + "/calificaciones/INS-T1", docenteB, "{\"valor\":\"9\"}")
				.andExpect(status().isNotFound());
		post(BASE + "/actas/" + acta + "/cierre", docenteB, null).andExpect(status().isNotFound());
		get(BASE + "/actas/" + acta + "/exportacion", docenteB).andExpect(status().isNotFound());

		post(BASE + "/actas", docenteB, "{\"comisionId\":\"COM-x\",\"periodo\":\"2026-1\",\"escalaId\":\""
				+ escala + "\",\"inscripcionIds\":[\"INS-X\"]}")
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.codigo").value("ESCALA_NO_ENCONTRADA"));

		Integer cargadas = jdbc.queryForObject(
				"select count(*) from notas_calificacion where acta_id = ?::uuid and valor is not null",
				Integer.class, acta);
		assertEquals(0, cargadas);
	}

	@Test
	void rolesSinPermisoReciben403() throws Exception {
		Authentication admin = sesion("admin-a", INSTITUCION_A, "ADMIN");
		Authentication docente = sesion("docente-a", INSTITUCION_A, "DOCENTE");
		Authentication alumno = sesion("alumno-a", INSTITUCION_A, "ALUMNO");
		String escala = crearEscala(admin, "Roles", 1);
		String acta = crearActa(docente, escala, "COM-roles", "INS-R1");

		post(BASE + "/escalas", docente,
				"{\"nombre\":\"Nueva\",\"minimo\":0,\"maximo\":10,\"decimales\":1,\"notaAprobacion\":4}")
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.codigo").value("ROL_NO_PERMITIDO"));
		get(BASE + "/actas/" + acta, alumno).andExpect(status().isForbidden());
		post(BASE + "/actas/" + acta + "/reapertura", docente, "{\"motivo\":\"Motivo suficientemente largo\"}")
				.andExpect(status().isForbidden());
		post(BASE + "/actas/" + acta + "/calificaciones/INS-R1/correcciones", docente,
				"{\"motivo\":\"Motivo suficientemente largo\",\"valor\":\"5\"}")
				.andExpect(status().isForbidden());

		Authentication sinTenant = new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
				"sin-tenant", "x", List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority(
						"ROLE_DOCENTE")));
		get(BASE + "/actas/" + acta, sinTenant).andExpect(status().isForbidden())
				.andExpect(jsonPath("$.codigo").value("SIN_INSTITUCION"));
	}

	@Test
	void correccionAuditadaYReaperturaQuedanEnHistorial() throws Exception {
		Authentication admin = sesion("admin-a", INSTITUCION_A, "ADMIN");
		Authentication docente = sesion("docente-a", INSTITUCION_A, "DOCENTE");
		String escala = crearEscala(admin, "Correccion", 1);
		String acta = crearActa(docente, escala, "COM-corr", "INS-C1");
		String ruta = BASE + "/actas/" + acta;

		put(ruta + "/calificaciones/INS-C1", docente, "{\"valor\":\"7,5\"}").andExpect(status().isOk());
		post(ruta + "/calificaciones/INS-C1/correcciones", admin,
				"{\"motivo\":\"Correccion sobre acta todavia abierta\",\"valor\":\"8\"}")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.codigo").value("ACTA_ABIERTA"));
		post(ruta + "/cierre", docente, null).andExpect(status().isOk());

		post(ruta + "/calificaciones/INS-C1/correcciones", admin, "{\"motivo\":\"corto\",\"valor\":\"8\"}")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("VALIDACION"));
		post(ruta + "/calificaciones/INS-C1/correcciones", admin,
				"{\"motivo\":\"Error de carga en el acta 2026-1\",\"valor\":\"7,5\"}")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.codigo").value("SIN_CAMBIOS"));
		post(ruta + "/calificaciones/INS-C1/correcciones", admin,
				"{\"motivo\":\"Error de carga en el acta 2026-1\",\"valor\":\"8,0\"}")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.valorFormateado").value("8,0"));

		post(ruta + "/reapertura", admin, "{\"motivo\":\"Pedido de revision del docente\"}")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.estado").value("ABIERTA"));
		put(ruta + "/calificaciones/INS-C1", docente, "{\"valor\":\"9\"}").andExpect(status().isOk());

		String historial = get(ruta + "/historial", docente).andReturn().getResponse().getContentAsString();
		assertTrue(historial.contains("\"tipo\":\"CORRECCION_AUDITADA\""), historial);
		assertTrue(historial.contains("\"antes\":\"7.5\""), historial);
		assertTrue(historial.contains("\"despues\":\"8.0\""), historial);
		assertTrue(historial.contains("Error de carga en el acta 2026-1"), historial);
		assertTrue(historial.contains("\"tipo\":\"ACTA_REABIERTA\""), historial);
		assertTrue(historial.contains("Pedido de revision del docente"), historial);
	}

	@Test
	void historialEsInmutableEnLaBaseDeDatos() throws Exception {
		Authentication admin = sesion("admin-a", INSTITUCION_A, "ADMIN");
		Authentication docente = sesion("docente-a", INSTITUCION_A, "DOCENTE");
		String escala = crearEscala(admin, "Inmutable", 1);
		crearActa(docente, escala, "COM-inm", "INS-I1");
		Long id = jdbc.queryForObject("select min(id) from notas_historial", Long.class);
		assertTrue(id != null);

		assertThrows(DataAccessException.class,
				() -> jdbc.update("update notas_historial set motivo = 'alterado' where id = ?", id));
		assertThrows(DataAccessException.class,
				() -> jdbc.update("delete from notas_historial where id = ?", id));
		assertThrows(DataAccessException.class, () -> jdbc.execute("truncate notas_historial"));
		Integer restantes = jdbc.queryForObject("select count(*) from notas_historial where id = ?", Integer.class,
				id);
		assertEquals(1, restantes);
	}

	@Test
	void cargasConcurrentesSobreUnActaSeSerializan() throws Exception {
		Authentication admin = sesion("admin-a", INSTITUCION_A, "ADMIN");
		Authentication docente = sesion("docente-a", INSTITUCION_A, "DOCENTE");
		String escala = crearEscala(admin, "Concurrencia", 1);
		String[] inscripciones = IntStream.range(0, 20).mapToObj(i -> "INS-P" + i).toArray(String[]::new);
		String acta = crearActa(docente, escala, "COM-conc", inscripciones);

		ExecutorService pool = Executors.newFixedThreadPool(8);
		try {
			List<Future<Integer>> resultados = new ArrayList<>();
			for (int i = 0; i < inscripciones.length; i++) {
				String inscripcion = inscripciones[i];
				String valor = (i % 10) + ",0";
				resultados.add(pool.submit(() -> put(BASE + "/actas/" + acta + "/calificaciones/" + inscripcion,
						docente, "{\"valor\":\"" + valor + "\"}").andReturn().getResponse().getStatus()));
			}
			for (Future<Integer> resultado : resultados) {
				assertEquals(200, resultado.get());
			}
		} finally {
			pool.shutdown();
		}

		UUID actaId = UUID.fromString(acta);
		Integer conNota = jdbc.queryForObject(
				"select count(*) from notas_calificacion where acta_id = ? and valor is not null", Integer.class,
				actaId);
		Integer historial = jdbc.queryForObject(
				"select count(*) from notas_historial where acta_id = ? and tipo = 'NOTA_CARGADA'", Integer.class,
				actaId);
		assertEquals(20, conNota);
		assertEquals(20, historial);
	}

	@Test
	void exportacionNeutralizaInyeccionDeFormulas() throws Exception {
		Authentication admin = sesion("admin-a", INSTITUCION_A, "ADMIN");
		Authentication docente = sesion("docente-a", INSTITUCION_A, "DOCENTE");
		String escala = crearEscala(admin, "Export", 1);
		String acta = crearActa(docente, escala, "COM-exp", "=HYPERLINK(\\\"http://evil.example\\\")");

		String csv = get(BASE + "/actas/" + acta + "/exportacion", docente).andReturn().getResponse()
				.getContentAsString();
		assertTrue(csv.contains("\"'=HYPERLINK"), csv);
		assertFalse(csv.contains("\n=HYPERLINK"), csv);
	}

	@Test
	void decimalInvalidoEnExportacionSeRechaza() throws Exception {
		Authentication admin = sesion("admin-a", INSTITUCION_A, "ADMIN");
		Authentication docente = sesion("docente-a", INSTITUCION_A, "DOCENTE");
		String escala = crearEscala(admin, "Decimal", 1);
		String acta = crearActa(docente, escala, "COM-dec", "INS-D1");
		get(BASE + "/actas/" + acta + "/exportacion?decimal=raro", docente)
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("DECIMAL_INVALIDO"));
	}
}
