package ar.linsaftw.demo.adaptadores;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Autenticacion del namespace compat Guarani (ADR 0015): status e info publicos; lectura y escritura con
 * datos exigen HTTP Basic. Sin credenciales o con credenciales incorrectas responde 401 con WWW-Authenticate.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniSeguridadCompatIntegracionTest {

    /** Lectura implementada (sintetica) de v2; antes era un GAP 501 y ahora exige Basic igual que el resto. */
    private static final String LECTURA = "/guarani/rest/v2/alumnos-pasivos?fecha_desde=2027-01-01&fecha_hasta=2027-12-31";
    private static final String ESCRITURA = "/guarani/rest/v2/cursos";

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        GuaraniPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    private HttpResponse<String> crudo(String metodo, String ruta, String autorizacion) throws IOException, InterruptedException {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + puerto + ruta));
        if (autorizacion != null) {
            b.header("Authorization", autorizacion);
        }
        b.method(metodo, metodo.equals("POST")
                ? HttpRequest.BodyPublishers.ofString("{}")
                : HttpRequest.BodyPublishers.noBody());
        if (metodo.equals("POST")) {
            b.header("Content-Type", "application/json");
        }
        return HttpClient.newHttpClient().send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static String basicIncorrecto() {
        return ClienteAccesoPrueba.basic(ClienteAccesoPrueba.USUARIO_GUARANI_PRUEBA, "clave-equivocada");
    }

    @Test
    void lecturaSinCredencialesResponde401ConWwwAuthenticate() throws Exception {
        HttpResponse<String> r = crudo("GET", LECTURA, null);
        assertEquals(401, r.statusCode());
        assertTrue(r.headers().firstValue("WWW-Authenticate").orElse("").startsWith("Basic"));
    }

    @Test
    void lecturaConCredencialesIncorrectasResponde401() throws Exception {
        HttpResponse<String> r = crudo("GET", LECTURA, basicIncorrecto());
        assertEquals(401, r.statusCode());
        assertTrue(r.headers().firstValue("WWW-Authenticate").orElse("").startsWith("Basic"));
    }

    @Test
    void escrituraSinCredencialesResponde401SinCsrfNiSesion() throws Exception {
        HttpResponse<String> r = crudo("POST", ESCRITURA, null);
        assertEquals(401, r.statusCode(), "la falta de Basic se rechaza antes que cualquier otra cosa");
        assertTrue(r.headers().firstValue("WWW-Authenticate").orElse("").startsWith("Basic"));
    }

    @Test
    void escrituraConCredencialesIncorrectasResponde401() throws Exception {
        HttpResponse<String> r = crudo("POST", ESCRITURA, basicIncorrecto());
        assertEquals(401, r.statusCode());
    }

    @Test
    void statusSinCredencialesSigueRespondiendo200() {
        assertEquals(200, ClienteAccesoPrueba.sinCredenciales(puerto)
                .enviar("GET", "/guarani/rest/v1/status", null, null, null).estado());
    }

    @Test
    void lecturaConCredencialesCorrectasLlegaAlControlador() {
        Respuesta r = new ClienteAccesoPrueba(puerto).enviar("GET", LECTURA, null, null, null);
        assertEquals(200, r.estado());
    }
}
