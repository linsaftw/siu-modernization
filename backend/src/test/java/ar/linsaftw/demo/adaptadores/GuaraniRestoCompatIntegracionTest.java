package ar.linsaftw.demo.adaptadores;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.ObjectMapper;

/**
 * Resto de operaciones del namespace compat: 501 explicito para las del spec, 404 para rutas inexistentes,
 * 405 para metodos no declarados, y aislamiento (sin cookies ni sesion). Nada de esto es compatibilidad.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniRestoCompatIntegracionTest {

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        GuaraniPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    private ClienteAccesoPrueba cliente() {
        return new ClienteAccesoPrueba(puerto);
    }

    /*
     * Desde que las 83 operaciones del spec estan implementadas (sinteticas), ya no hay ninguna 501 que probar.
     * Estos dos casos conservan la intencion (codigo explicito de error, sin CSRF ni sesion) sobre una ruta
     * inexistente cercana al spec, que responde 404 con COMPAT_RUTA_NO_EXISTE.
     */
    @Test
    void rutaCercanaAlSpecQueNoExisteResponde404ConCodigoExplicito() throws Exception {
        Respuesta r = cliente().enviar("GET", "/guarani/rest/v2/alumnos-pasivos-no-existe", null, null, null);
        assertEquals(404, r.estado());
        assertEquals("COMPAT_RUTA_NO_EXISTE", new ObjectMapper().readTree(r.cuerpo()).get("codigo").asString());
    }

    @Test
    void escrituraSobreRutaInexistenteNoExigeCsrfNiSesionResponde404() throws Exception {
        Respuesta r = cliente().enviar("POST", "/guarani/rest/v2/alumnos-pasivos-no-existe", "{}", null, null);
        assertEquals(404, r.estado(), "no debe ser 403 por CSRF ni 401 por sesion");
        assertEquals("COMPAT_RUTA_NO_EXISTE", new ObjectMapper().readTree(r.cuerpo()).get("codigo").asString());
    }

    @Test
    void operacionSoloDeV2Responde404EnV1() {
        Respuesta r = cliente().enviar("GET", "/guarani/rest/v1/alumnos-pasivos", null, null, null);
        assertEquals(404, r.estado());
    }

    @Test
    void rutaInexistenteResponde404ConCodigoPropio() throws Exception {
        Respuesta r = cliente().enviar("GET", "/guarani/rest/v2/no-existe", null, null, null);
        assertEquals(404, r.estado());
        assertEquals("COMPAT_RUTA_NO_EXISTE", new ObjectMapper().readTree(r.cuerpo()).get("codigo").asString());
    }

    @Test
    void metodoNoDeclaradoResponde405ConAllow() throws Exception {
        HttpResponse<String> r = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + puerto + "/guarani/rest/v1/status"))
                        .method("DELETE", HttpRequest.BodyPublishers.noBody()).build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(405, r.statusCode());
        assertEquals("GET", r.headers().firstValue("Allow").orElse(""));
    }

    @Test
    void elNamespaceNoCreaSesionNiCookies() {
        Respuesta r = cliente().enviar("GET", "/guarani/rest/v2/alumnos-pasivos", null, null, null);
        assertNull(r.setCookie(), "compat es stateless: no debe emitir JSESSIONID");
    }

    @Test
    void laApiPropiaSigueSiendoLaMismaYNoRespondeComoCompat() {
        Respuesta r = cliente().enviar("GET", "/api/demo/v1/acceso/csrf", null, null, null);
        assertEquals(200, r.estado());
        assertTrue(r.cuerpo().contains("token"), "la API propia no cambia por el adaptador");
    }
}
