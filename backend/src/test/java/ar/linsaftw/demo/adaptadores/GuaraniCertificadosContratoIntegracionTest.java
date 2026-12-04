package ar.linsaftw.demo.adaptadores;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Contrato de {@code GET /guarani/rest/v1|v2/alumnos/{alumno}/certificados/{certificado}}.
 *
 * <p><b>SINTETICO: la regla de cumplimiento NO es la real de Guarani.</b> Los specs solo definen la forma
 * de la respuesta ({@code AlumnoCertificado.cumple_condiciones}, booleano). El adaptador usa una regla
 * inventada (certificado par = cumple). Estas pruebas verifican forma, rutas y codigos, no la regla de negocio.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniCertificadosContratoIntegracionTest {

    private static final String RUTA = "/alumnos/{alumno}/certificados/{certificado}";
    private static final ObjectMapper JSON = new ObjectMapper();

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        GuaraniPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    @Test
    void ambosSpecsDeclaranLaOperacionConEsquemaCumpleCondiciones() {
        for (String version : new String[] {"v1", "v2"}) {
            JsonNode spec = GuaraniPrueba.spec(version);
            JsonNode get = spec.get("paths").get(RUTA).get("get");
            assertEquals("#/definitions/AlumnoCertificado",
                    get.get("responses").get("200").get("schema").get("$ref").asString(), version);
            JsonNode propiedad = spec.get("definitions").get("AlumnoCertificado").get("properties")
                    .get("cumple_condiciones");
            assertEquals("boolean", propiedad.get("type").asString(), version);
        }
    }

    @Test
    void v1YV2RespondenConLaMismaFormaSintetica() throws Exception {
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        for (String version : new String[] {"v1", "v2"}) {
            // SINTETICO: certificado par -> true, impar -> false (regla inventada, no la de Guarani).
            Respuesta par = cliente.enviar("GET", "/guarani/rest/" + version + "/alumnos/7/certificados/2", null,
                    null, null);
            assertEquals(200, par.estado(), version);
            JsonNode cuerpoPar = JSON.readTree(par.cuerpo());
            assertEquals(1, cuerpoPar.size(), "solo cumple_condiciones: " + version);
            assertTrue(cuerpoPar.get("cumple_condiciones").asBoolean(), version);

            Respuesta impar = cliente.enviar("GET", "/guarani/rest/" + version + "/alumnos/7/certificados/3", null,
                    null, null);
            assertEquals(200, impar.estado(), version);
            assertFalse(JSON.readTree(impar.cuerpo()).get("cumple_condiciones").asBoolean(), version);
        }
    }

    @Test
    void idsNoNumericosOCeroRespondenNotFoundNuncaGap501NiError500() throws Exception {
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        String[][] invalidos = {{"x", "2"}, {"7", "abc"}, {"0", "2"}, {"7", "0"}, {"-1", "2"}};
        for (String[] par : invalidos) {
            String ruta = "/guarani/rest/v1/alumnos/" + par[0] + "/certificados/" + par[1];
            Respuesta r = cliente.enviar("GET", ruta, null, null, null);
            assertEquals(404, r.estado(), ruta);
        }
    }

    @Test
    void alumnosPasivosYaNoEsGapYExigeLosFiltrosDelSpec() {
        // Antes: GAP 501. Ahora implementado (sintetico, ver GuaraniAlumnosContratoIntegracionTest).
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        Respuesta sinFiltros = cliente.enviar("GET", "/guarani/rest/v2/alumnos-pasivos", null, null, null);
        assertEquals(400, sinFiltros.estado(), "fecha_desde y fecha_hasta son obligatorios en el spec");
    }
}
