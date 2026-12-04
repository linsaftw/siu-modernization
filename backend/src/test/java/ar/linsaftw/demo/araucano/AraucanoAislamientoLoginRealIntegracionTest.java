package ar.linsaftw.demo.araucano;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import ar.linsaftw.demo.soporte.PostgresPrueba;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * A01 con LOGIN REAL (POST /acceso/sesiones sobre HTTP) contra PostgreSQL 17 real.
 * Aislamiento entre INST-SINT-A y INST-SINT-B: la institucion sale de la sesion, nunca del cliente.
 * Rol cruzado: 403 con ARAU-403-ROL. Parametro institucion ajeno: 403 con ARAU-403-INSTITUCION.
 * Catalogos (V602): instituciones y titulos son del tenant de la sesion; el mismo codigo en dos tenants no colisiona.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
		"araucano.export.permitir-layout-provisional=true",
		"araucano.sintetico.habilitado=true",
		"demo.acceso.login-por-ip=100000",
		"demo.acceso.login-por-usuario=100000"})
class AraucanoAislamientoLoginRealIntegracionTest {

	private static final String CLAVE = "Clave-Sintetica-2027!";
	private static final String BASE = "/api/demo/v1/araucano";
	private static final String SOLICITUD = "{\"archivos\":[1],\"codificacion\":\"UTF-8\"}";

	@DynamicPropertySource
	static void datasource(DynamicPropertyRegistry registro) {
		PostgresPrueba.registrar(registro);
	}

	@LocalServerPort
	int puerto;

	@Autowired
	JdbcClient jdbc;

	private ClienteAccesoPrueba cliente() {
		return new ClienteAccesoPrueba(puerto);
	}

	private static String exportar(ClienteAccesoPrueba c, String cookie, int anio, String cuerpo) {
		return c.mutar("POST", BASE + "/periodos/" + anio + "/exportaciones", cuerpo, cookie).cuerpo();
	}

	@Test
	void cadaInstitucionSoloExportaSusPropiosRegistros() {
		ClienteAccesoPrueba c = cliente();
		String cookieA = c.loginCookie("admin.a", CLAVE);
		String cookieB = c.loginCookie("admin.b", CLAVE);
		int anio = 2041;

		Respuesta siembra = c.mutar("POST", BASE + "/fuente-sintetica/" + anio, null, cookieA);
		assertEquals(200, siembra.estado(), siembra.cuerpo());

		Respuesta exportaB = c.mutar("POST", BASE + "/periodos/" + anio + "/exportaciones", SOLICITUD, cookieB);
		assertEquals(200, exportaB.estado(), exportaB.cuerpo());
		assertEquals(0, (Integer) JsonPath.read(exportaB.cuerpo(), "$[0].registros"),
				"B no debe ver registros sembrados por A");

		Respuesta exportaA = c.mutar("POST", BASE + "/periodos/" + anio + "/exportaciones", SOLICITUD, cookieA);
		assertEquals(200, exportaA.estado(), exportaA.cuerpo());
		assertTrue((Integer) JsonPath.read(exportaA.cuerpo(), "$[0].registros") > 0);

		long filasDeB = jdbc.sql("SELECT count(*) FROM araucano_fuente_registro WHERE institucion = 'INST-SINT-B' "
						+ "AND periodo_anio = :anio").param("anio", anio).query(Long.class).single();
		assertEquals(0L, filasDeB);
	}

	@Test
	void exportacionAjenaNoSeConsultaNiDescarga() {
		ClienteAccesoPrueba c = cliente();
		String cookieA = c.loginCookie("admin.a", CLAVE);
		String cookieB = c.loginCookie("admin.b", CLAVE);
		int anio = 2042;
		c.mutar("POST", BASE + "/fuente-sintetica/" + anio, null, cookieA);
		String cuerpo = exportar(c, cookieA, anio, SOLICITUD);
		long idA = ((Number) JsonPath.read(cuerpo, "$[0].id")).longValue();

		Respuesta propia = c.leer(BASE + "/exportaciones/" + idA, cookieA);
		assertEquals(200, propia.estado(), propia.cuerpo());
		assertEquals(404, c.leer(BASE + "/exportaciones/" + idA, cookieB).estado());
		Respuesta contenidoAjeno = c.leer(BASE + "/exportaciones/" + idA + "/contenido", cookieB);
		assertEquals(404, contenidoAjeno.estado(), contenidoAjeno.cuerpo());
		assertEquals(200, c.leer(BASE + "/exportaciones/" + idA + "/contenido", cookieA).estado());
	}

	@Test
	void catalogoDeTituloEsDelTenantDeLaSesion() {
		ClienteAccesoPrueba c = cliente();
		String cookieA = c.loginCookie("admin.a", CLAVE);
		String cookieB = c.loginCookie("admin.b", CLAVE);

		Respuesta escribeA = c.mutar("PUT", BASE + "/titulos/TITX1", "{\"nombre\":\"Titulo exclusivo de A\"}", cookieA);
		assertEquals(200, escribeA.estado(), escribeA.cuerpo());
		assertFalse(c.leer(BASE + "/titulos?limit=200", cookieB).cuerpo().contains("Titulo exclusivo de A"),
				"B no debe ver el catalogo escrito por A");

		Respuesta escribeB = c.mutar("PUT", BASE + "/titulos/TITX1", "{\"nombre\":\"Titulo exclusivo de B\"}", cookieB);
		assertEquals(200, escribeB.estado(), escribeB.cuerpo());
		String listaA = c.leer(BASE + "/titulos?limit=200", cookieA).cuerpo();
		assertTrue(listaA.contains("Titulo exclusivo de A"), listaA);
		assertFalse(listaA.contains("Titulo exclusivo de B"), "A no debe ver el titulo de B");

		long filas = jdbc.sql("SELECT count(*) FROM araucano_titulo WHERE codigo = 'TITX1'")
				.query(Long.class).single();
		assertEquals(2L, filas, "mismo codigo en dos tenants: una fila por institucion");
	}

	@Test
	void institucionAjenaEnElParametroResponde403() {
		ClienteAccesoPrueba c = cliente();
		String cookieA = c.loginCookie("admin.a", CLAVE);
		Respuesta exporta = c.mutar("POST", BASE + "/periodos/2043/exportaciones",
				"{\"archivos\":[1],\"codificacion\":\"UTF-8\",\"institucion\":\"INST-SINT-B\"}", cookieA);
		assertEquals(403, exporta.estado(), exporta.cuerpo());
		assertEquals("ARAU-403-INSTITUCION", JsonPath.read(exporta.cuerpo(), "$.codigo"));

		Respuesta siembra = c.mutar("POST", BASE + "/fuente-sintetica/2043?institucion=INST-SINT-B", null, cookieA);
		assertEquals(403, siembra.estado(), siembra.cuerpo());
		assertEquals("ARAU-403-INSTITUCION", JsonPath.read(siembra.cuerpo(), "$.codigo"));
	}

	@Test
	void institucionPropiaEnElParametroEsAceptada() {
		ClienteAccesoPrueba c = cliente();
		String cookieA = c.loginCookie("admin.a", CLAVE);
		Respuesta siembra = c.mutar("POST", BASE + "/fuente-sintetica/2044?institucion=INST-SINT-A", null, cookieA);
		assertEquals(200, siembra.estado(), siembra.cuerpo());
	}

	@Test
	void rolCruzadoRecibeProhibidoConCodigoDeRol() {
		ClienteAccesoPrueba c = cliente();
		String cookieAnalista = c.loginCookie("analista.a", CLAVE);
		Respuesta exporta = c.mutar("POST", BASE + "/periodos/2045/exportaciones", SOLICITUD, cookieAnalista);
		assertEquals(403, exporta.estado(), exporta.cuerpo());
		assertEquals("ARAU-403-ROL", JsonPath.read(exporta.cuerpo(), "$.codigo"));

		assertEquals(200, c.leer(BASE + "/titulos", cookieAnalista).estado());
		Respuesta alumno = c.leer(BASE + "/titulos", c.loginCookie("alumno.a", CLAVE));
		assertEquals(403, alumno.estado(), alumno.cuerpo());
		assertEquals("ARAU-403-ROL", JsonPath.read(alumno.cuerpo(), "$.codigo"));
	}
}
