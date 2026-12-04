package ar.linsaftw.demo.inscripcion;

import static org.assertj.core.api.Assertions.assertThat;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import ar.linsaftw.demo.soporte.PostgresPrueba;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Inscripcion de punta a punta con LOGIN REAL (POST /acceso/sesiones) contra PostgreSQL 17 real.
 * El alumno sale de la sesion (usuario de acceso) y el tenant del codigo de institucion (INST-SINT-A/B).
 * Rol no alumno: 403. Sin sesion: 401. Misma Idempotency-Key: mismo resultado, sin duplicar.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "demo.acceso.login-por-ip=100000",
        "demo.acceso.login-por-usuario=100000"})
class InscripcionLoginRealIntegracionTest {

    private static final String CLAVE = "Clave-Sintetica-2027!";
    private static final String OFERTAS = "/api/demo/v1/inscripcion/ofertas";
    private static final String SOLICITUDES = "/api/demo/v1/inscripcion/solicitudes";
    private static final String OFERTA = "OFE-2027-PROG1";
    private static final String CUERPO = "{\"ofertaId\":\"" + OFERTA + "\"}";

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final HttpClient HTTP = HttpClient.newHttpClient();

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

    /** POST de inscripcion con CSRF de la misma sesion y la cabecera Idempotency-Key. */
    private Respuesta inscribir(ClienteAccesoPrueba c, String cookie, String clave) {
        return inscribir(c, cookie, clave, OFERTA);
    }

    private Respuesta inscribir(ClienteAccesoPrueba c, String cookie, String clave, String oferta) {
        ClienteAccesoPrueba.Sesion s = c.csrf(cookie);
        String cuerpo = "{\"ofertaId\":\"" + oferta + "\"}";
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create("http://localhost:" + puerto + SOLICITUDES))
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/json")
                    .header("Cookie", s.cookie())
                    .header(s.cabeceraCsrf(), s.tokenCsrf())
                    .header("Idempotency-Key", clave)
                    .POST(HttpRequest.BodyPublishers.ofString(cuerpo))
                    .build();
            HttpResponse<String> r = HTTP.send(req, HttpResponse.BodyHandlers.ofString());
            return new Respuesta(r.statusCode(), r.body(), null, null);
        } catch (IOException e) {
            throw new IllegalStateException("Fallo de E/S contra el servidor de prueba", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    private static String solicitudId(Respuesta r) {
        return JSON.readTree(r.cuerpo()).path("solicitudId").asString();
    }

    private long solicitudesDe(String institucion, String alumno) {
        return jdbc.sql("""
                SELECT count(*) FROM inscripcion_solicitud
                WHERE institucion_id = :inst AND alumno_id = :alumno AND oferta_id = :oferta
                  AND estado <> 'CANCELADA'""")
                .param("inst", institucion)
                .param("alumno", alumno)
                .param("oferta", OFERTA)
                .query(Long.class)
                .single();
    }

    @Test
    void alumnoAListaOfertasConLoginReal() {
        ClienteAccesoPrueba c = cliente();
        String cookie = c.loginCookie("alumno.a", CLAVE);

        Respuesta r = c.leer(OFERTAS, cookie);

        assertThat(r.estado()).isEqualTo(200);
        assertThat(r.cuerpo()).contains(OFERTA).contains("TDS-PROG1");
    }

    @Test
    void alumnoAInscribeConComprobanteYRepetirLaClaveNoDuplica() {
        ClienteAccesoPrueba c = cliente();
        String cookie = c.loginCookie("alumno.a", CLAVE);
        String clave = "idem-alumno-a-" + System.nanoTime();

        Respuesta primera = inscribir(c, cookie, clave);
        assertThat(primera.estado()).isEqualTo(201);
        assertThat(primera.cuerpo()).contains("\"estado\":\"CONFIRMADA\"").contains("\"reproducida\":false");
        String solicitud = solicitudId(primera);

        Respuesta repetida = inscribir(c, cookie, clave);
        assertThat(repetida.estado()).isEqualTo(primera.estado());
        assertThat(solicitudId(repetida)).isEqualTo(solicitud);
        assertThat(repetida.cuerpo()).contains("\"reproducida\":true");

        assertThat(solicitudesDe("INST-SINT-A", "alumno.a")).isEqualTo(1);

        Respuesta comprobante = c.leer(SOLICITUDES + "/" + solicitud + "/recibos", cookie);
        assertThat(comprobante.estado()).isEqualTo(200);
        assertThat(comprobante.cuerpo()).isNotEqualTo("[]");
    }

    @Test
    void alumnoBNoVeNiModificaDatosDeA() {
        ClienteAccesoPrueba c = cliente();
        String cookieA = c.loginCookie("alumno.a", CLAVE);
        // Otra oferta que la de los demas metodos: la base es compartida entre pruebas de la misma JVM.
        String solicitudA = solicitudId(inscribir(c, cookieA, "idem-cruce-" + System.nanoTime(), "OFE-2027-BD1"));

        String cookieB = c.loginCookie("alumno.b", CLAVE);
        Respuesta solicitudesB = c.leer(SOLICITUDES, cookieB);

        assertThat(solicitudesB.estado()).isEqualTo(200);
        assertThat(solicitudesB.cuerpo()).doesNotContain(solicitudA);
        assertThat(solicitudesDe("INST-SINT-B", "alumno.b")).isZero();
        assertThat(c.leer(OFERTAS, cookieB).cuerpo()).contains(OFERTA);
    }

    @Test
    void rolNoAlumnoRecibe403AlLeerYAlInscribirse() {
        ClienteAccesoPrueba c = cliente();
        String cookie = c.loginCookie("docente.a", CLAVE);

        assertThat(c.leer(OFERTAS, cookie).estado()).isEqualTo(403);
        assertThat(inscribir(c, cookie, "idem-docente-" + System.nanoTime()).estado()).isEqualTo(403);
    }

    @Test
    void sinSesionRecibe401() {
        ClienteAccesoPrueba c = cliente();

        assertThat(c.enviarAnonimo("GET", OFERTAS, null).estado()).isEqualTo(401);
        assertThat(c.enviarAnonimo("POST", SOLICITUDES, "{\"ofertaId\":\"" + OFERTA + "\"}").estado()).isEqualTo(401);
    }
}
