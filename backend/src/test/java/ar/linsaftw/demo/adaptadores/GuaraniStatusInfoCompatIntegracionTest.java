package ar.linsaftw.demo.adaptadores;

import static org.junit.jupiter.api.Assertions.assertEquals;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import java.util.Iterator;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * GET status e info del namespace compat Guarani contra HTTP real y PostgreSQL 17. El schema de info
 * se valida contra definitions/info de cada spec. Alcance: solo estas dos operaciones estan implementadas.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniStatusInfoCompatIntegracionTest {

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        GuaraniPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    private ClienteAccesoPrueba cliente() {
        return new ClienteAccesoPrueba(puerto);
    }

    @Test
    void statusResponde200EnAmbasVersionesSinCookies() {
        for (String v : new String[] {"v1", "v2"}) {
            Respuesta r = cliente().enviar("GET", "/guarani/rest/" + v + "/status", null, null, null);
            assertEquals(200, r.estado(), v);
            assertNull(r.setCookie(), "status no debe crear sesion: " + v);
        }
    }

    @Test
    void infoRespondeConLaFormaDeDefinitionsInfoDelSpec() throws Exception {
        for (String v : new String[] {"v1", "v2"}) {
            Respuesta r = cliente().enviar("GET", "/guarani/rest/" + v + "/info", null, null, null);
            assertEquals(200, r.estado(), v);
            assertNull(r.setCookie(), "info no debe crear sesion: " + v);
            JsonNode cuerpo = new ObjectMapper().readTree(r.cuerpo());
            JsonNode esquema = GuaraniPrueba.spec(v).get("definitions").get("info");
            assertTrue(cuerpo.isObject(), v);

            Set<String> declarados = new java.util.HashSet<>();
            esquema.get("properties").propertyNames().forEach(declarados::add);
            Set<String> recibidos = new java.util.HashSet<>();
            cuerpo.propertyNames().forEach(recibidos::add);
            assertEquals(declarados, recibidos, "campos de info distintos al spec " + v);

            Iterator<String> nombres = declarados.iterator();
            while (nombres.hasNext()) {
                String campo = nombres.next();
                String tipo = esquema.get("properties").get(campo).get("type").asString();
                JsonNode valor = cuerpo.get(campo);
                assertEquals("string", tipo, "el spec declara string para " + campo);
                assertTrue(valor.isString(), "campo " + campo + " debe ser string en " + v);
            }
            assertEquals(v.substring(1), cuerpo.get("api_major").asString(), v);
        }
    }

    @Test
    void statusEInfoNoRequierenSesionNiCsrf() {
        // Decision de ADR 0014: el spec no declara security; ambos son publicos. Sin cookie, sin token.
        assertEquals(200, cliente().enviar("GET", "/guarani/rest/v2/status", null, null, null).estado());
        assertEquals(200, cliente().enviar("GET", "/guarani/rest/v2/info", null, null, null).estado());
    }

    @Test
    void elPrefijoDeOtraVersionNoSeTrataComoImplementado() {
        Respuesta r = cliente().enviar("GET", "/guarani/rest/v3/info", null, null, null);
        assertEquals(404, r.estado(), "v3 no existe en el spec");
    }
}
