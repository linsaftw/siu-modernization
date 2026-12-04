package ar.linsaftw.demo.adaptadores.convocatorias;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import ar.linsaftw.demo.soporte.PostgresPrueba;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Contrato Guarani del grupo convocatorias-preinscriptos-inscripciones. Las claves esperadas salen del spec publico
 * (docs/inventory/specs/guarani_v1.json y guarani_v2.json), no de constantes del adaptador. Datos sinteticos.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniConvocatoriasContratoIntegracionTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        PostgresPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    @Test
    void grupoConvocatoriasPreinscriptosInscripcionesEnV1() throws Exception {
        verificarGrupo("v1");
    }

    @Test
    void grupoConvocatoriasPreinscriptosInscripcionesEnV2() throws Exception {
        verificarGrupo("v2");
    }

    private void verificarGrupo(String version) throws Exception {
        JsonNode spec = spec(version);
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        String base = "/guarani/rest/" + version;

        // Modificacion de convocatoria: PUT idempotente, 204 y valor visible en la definicion.
        String cuerpo = "{\"descripcion\":\"Relevamiento socioeconomico sintetico actualizado\","
                + "\"fecha_hasta\":\"2027-03-31\"}";
        assertEquals(204, cliente.enviar("PUT", base + "/convocatorias/1", cuerpo, null, null).estado(),
                version + " PUT convocatoria");
        assertEquals(204, cliente.enviar("PUT", base + "/convocatorias/1", cuerpo, null, null).estado(),
                version + " PUT convocatoria repetido");
        assertProblema(cliente.enviar("PUT", base + "/convocatorias/999", cuerpo, null, null), 404,
                version + " PUT convocatoria inexistente");
        assertProblema(cliente.enviar("PUT", base + "/convocatorias/1",
                "{\"fecha_desde\":\"10-02-2027\"}", null, null), 400, version + " PUT fecha invalida");

        // Definicion de la convocatoria
        Respuesta definicion = cliente.enviar("GET", base + "/convocatorias/1/definicion", null, null, null);
        assertEquals(200, definicion.estado(), version + " definicion");
        JsonNode itemsDefinicion = JSON.readTree(definicion.cuerpo());
        assertFormaLista(spec, "DefinicionConvocatoria", itemsDefinicion, version + " definicion");
        assertTrue(itemsDefinicion.get(0).get("descripcion").asString().contains("actualizado"),
                version + " definicion refleja el PUT");
        assertProblema(cliente.enviar("GET", base + "/convocatorias/999/definicion", null, null, null), 404,
                version + " definicion inexistente");
        assertProblema(cliente.enviar("GET", base + "/convocatorias/abc/definicion", null, null, null), 400,
                version + " definicion id invalido");

        // Aspirantes
        Respuesta aspirantes = cliente.enviar("GET", base + "/convocatorias/1/aspirantes", null, null, null);
        assertEquals(200, aspirantes.estado(), version + " aspirantes");
        JsonNode itemsAspirantes = JSON.readTree(aspirantes.cuerpo());
        assertFormaLista(spec, "AspiranteConvocatoria", itemsAspirantes, version + " aspirantes");
        assertEquals(2, itemsAspirantes.size(), version + " aspirantes cuenta");
        assertProblema(cliente.enviar("GET", base + "/convocatorias/999/aspirantes", null, null, null), 404,
                version + " aspirantes convocatoria inexistente");

        // Preinscriptos: agenda
        Respuesta agenda = cliente.enviar("GET", base + "/preinscriptos/1/agenda", null, null, null);
        assertEquals(200, agenda.estado(), version + " agenda preinscripto");
        JsonNode itemsAgenda = JSON.readTree(agenda.cuerpo());
        assertFormaLista(spec, "Turno", itemsAgenda, version + " agenda preinscripto");
        assertEquals(3, itemsAgenda.size(), version + " agenda preinscripto cuenta");
        assertEquals(2, JSON.readTree(cliente.enviar("GET", base + "/preinscriptos/1/agenda?fecha=2027-03-10",
                null, null, null).cuerpo()).size(), version + " agenda por fecha");
        assertProblema(cliente.enviar("GET", base + "/preinscriptos/1/agenda?fecha=10-03-2027", null, null, null),
                400, version + " agenda fecha invalida");
        assertProblema(cliente.enviar("GET", base + "/preinscriptos/999/agenda", null, null, null), 404,
                version + " agenda preinscripto inexistente");

        // Inscripciones
        Respuesta inscripcion = cliente.enviar("GET", base + "/inscripciones/5001", null, null, null);
        assertEquals(200, inscripcion.estado(), version + " inscripcion");
        assertClaves(spec, "Inscripcion", JSON.readTree(inscripcion.cuerpo()), version + " inscripcion");
        assertProblema(cliente.enviar("GET", base + "/inscripciones/9999", null, null, null), 404,
                version + " inscripcion inexistente");
        assertProblema(cliente.enviar("GET", base + "/inscripciones/abc", null, null, null), 400,
                version + " inscripcion id invalido");

        if (version.equals("v2")) {
            verificarSoloV2(cliente, spec, base);
        } else {
            // Reapertura y filtros de aspirantes existen solo en v2: en v1 la ruta no esta en el spec.
            assertEquals(404, cliente.enviar("POST", base + "/reaperturas-convocatorias",
                    "{\"id_convocatoria\":1,\"cuil\":\"20390000002\"}", null, null).estado(),
                    "reapertura no existe en v1");
        }
    }

    private void verificarSoloV2(ClienteAccesoPrueba cliente, JsonNode spec, String base) throws Exception {
        String rutaAspirantes = base + "/convocatorias/1/aspirantes";
        assertEquals(1, JSON.readTree(cliente.enviar("GET", rutaAspirantes + "?cuil=20390000001", null, null, null)
                .cuerpo()).size(), "filtro por cuil");
        assertEquals(0, JSON.readTree(cliente.enviar("GET", rutaAspirantes + "?con_reaperturas=S", null, null, null)
                .cuerpo()).size(), "sin reaperturas registradas aun");
        assertEquals(2, JSON.readTree(cliente.enviar("GET", rutaAspirantes + "?con_reaperturas=N", null, null, null)
                .cuerpo()).size(), "sin reaperturas: todos los de N");
        assertProblema(cliente.enviar("GET", rutaAspirantes + "?con_reaperturas=x", null, null, null), 400,
                "con_reaperturas invalido");

        String reapertura = "{\"id_convocatoria\":1,\"cuil\":\"20390000002\",\"observaciones\":\"sintetica\"}";
        Respuesta alta = cliente.enviar("POST", base + "/reaperturas-convocatorias", reapertura, null, null);
        assertEquals(201, alta.estado(), "alta de reapertura");
        Respuesta repetida = cliente.enviar("POST", base + "/reaperturas-convocatorias", reapertura, null, null);
        assertProblema(repetida, 422, "reapertura repetida no duplica");
        assertEquals(1, JSON.readTree(cliente.enviar("GET", rutaAspirantes + "?con_reaperturas=S", null, null, null)
                .cuerpo()).size(), "la reapertura aparece una sola vez");
        assertFormaLista(spec, "AspiranteConvocatoria", JSON.readTree(cliente.enviar("GET", rutaAspirantes,
                null, null, null).cuerpo()), "aspirantes v2 tras reapertura");
        assertProblema(cliente.enviar("POST", base + "/reaperturas-convocatorias",
                "{\"id_convocatoria\":1,\"cuil\":\"20390000009\"}", null, null), 404, "cuil inexistente");
        assertProblema(cliente.enviar("POST", base + "/reaperturas-convocatorias",
                "{\"id_convocatoria\":1}", null, null), 400, "reapertura sin cuil");
    }

    private static void assertFormaLista(JsonNode spec, String definicion, JsonNode cuerpo, String contexto) {
        assertTrue(cuerpo.isArray(), contexto + ": se esperaba arreglo");
        for (JsonNode item : cuerpo) {
            assertClaves(spec, definicion, item, contexto);
        }
    }

    private static void assertClaves(JsonNode spec, String definicion, JsonNode item, String contexto) {
        Set<String> esperadas = propiedades(spec, definicion);
        Set<String> recibidas = new TreeSet<>();
        item.propertyNames().forEach(recibidas::add);
        assertEquals(esperadas, recibidas, contexto + ": claves de " + definicion + " no coinciden con el spec");
    }

    private static void assertProblema(Respuesta r, int estado, String contexto) throws Exception {
        assertEquals(estado, r.estado(), contexto);
        JsonNode cuerpo = JSON.readTree(r.cuerpo());
        assertTrue(cuerpo.get("codigo") != null, contexto + ": falta el codigo de error");
    }

    private static Set<String> propiedades(JsonNode spec, String definicion) {
        Set<String> salida = new TreeSet<>();
        spec.get("definitions").get(definicion).get("properties").propertyNames().forEach(salida::add);
        return salida;
    }

    private static JsonNode spec(String version) throws Exception {
        Path archivo = Path.of("..", "docs", "inventory", "specs", "guarani_" + version + ".json");
        return JSON.readTree(Files.readString(archivo));
    }
}
