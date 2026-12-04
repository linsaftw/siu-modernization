package ar.linsaftw.demo.adaptadores.alumnos;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import ar.linsaftw.demo.soporte.PostgresPrueba;
import java.io.IOException;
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
 * Contrato de las operaciones de alumnos solo v2 ({@code alumnos-cambios-calidades}, {@code alumnos-no-regulares},
 * {@code alumnos-pasivos}). Las claves y tipos salen del spec real {@code docs/inventory/specs/guarani_v2.json}
 * (recursivo por {@code $ref} de historial y causas), no de constantes del adaptador. Datos sinteticos.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniAlumnosContratoIntegracionTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String BASE = "/guarani/rest/v2/";
    private static final String RANGO = "fecha_desde=2027-01-01&fecha_hasta=2027-12-31";

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        PostgresPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    @Test
    void cambiosCalidadesCumpleElSpec() throws Exception {
        verificarOperacion("alumnos-cambios-calidades", "AlumnosCambiosCalidades", RANGO);
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        JsonNode filtrado = JSON.readTree(cliente.enviar("GET",
                BASE + "alumnos-cambios-calidades?" + RANGO + "&motivo_calidad=2", null, null, null).cuerpo());
        assertEquals(1, filtrado.size(), "solo el egreso (motivo 2) cuenta");
        assertEquals(2, filtrado.get(0).get("persona").asInt());
        assertEquals(1, filtrado.get(0).get("historial").size(), "historial acotado al motivo");
    }

    @Test
    void noRegularesCumpleElSpec() throws Exception {
        verificarOperacion("alumnos-no-regulares", "AlumnosNoRegulares", RANGO);
    }

    @Test
    void pasivosCumpleElSpec() throws Exception {
        verificarOperacion("alumnos-pasivos", "AlumnosPasivos", RANGO);
    }

    @Test
    void sinCoincidenciasResponde200ConArregloVacio() throws Exception {
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        for (String op : new String[] {"alumnos-cambios-calidades", "alumnos-no-regulares", "alumnos-pasivos"}) {
            Respuesta r = cliente.enviar("GET", BASE + op + "?" + RANGO + "&persona=999999", null, null, null);
            assertEquals(200, r.estado(), op);
            assertTrue(JSON.readTree(r.cuerpo()).isArray() && JSON.readTree(r.cuerpo()).isEmpty(), op);
        }
    }

    @Test
    void faltanFechasOInvalidasResponden400() throws Exception {
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        String[] invalidas = {
            "",
            "?fecha_desde=2027-01-01",
            "?fecha_hasta=2027-12-31",
            "?fecha_desde=01-01-2027&fecha_hasta=2027-12-31",
            "?fecha_desde=2027-02-30&fecha_hasta=2027-12-31",
            "?fecha_desde=2027-12-31&fecha_hasta=2027-01-01",
        };
        for (String op : new String[] {"alumnos-cambios-calidades", "alumnos-no-regulares", "alumnos-pasivos"}) {
            for (String q : invalidas) {
                Respuesta r = cliente.enviar("GET", BASE + op + q, null, null, null);
                assertEquals(400, r.estado(), op + q);
                assertEquals("COMPAT_PARAMETROS_INVALIDOS", JSON.readTree(r.cuerpo()).get("codigo").asString(), op + q);
            }
        }
    }

    @Test
    void parametrosTipadosInvalidosResponden400() throws Exception {
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        assertEquals(400, cliente.enviar("GET", BASE + "alumnos-pasivos?" + RANGO + "&persona=abc", null, null, null)
                .estado());
        assertEquals(400, cliente.enviar("GET", BASE + "alumnos-no-regulares?" + RANGO + "&plan_cobrable=X", null,
                null, null).estado());
    }

    /** Recorre la operacion con filtro de rango y valida cada item contra su definicion del spec. */
    private void verificarOperacion(String operacion, String definicion, String query) throws Exception {
        JsonNode spec = spec();
        Respuesta r = new ClienteAccesoPrueba(puerto).enviar("GET", BASE + operacion + "?" + query, null, null, null);
        assertEquals(200, r.estado(), operacion);
        JsonNode cuerpo = JSON.readTree(r.cuerpo());
        assertTrue(cuerpo.isArray(), operacion + ": debe ser arreglo");
        assertTrue(cuerpo.size() > 0, operacion + ": datos sinteticos no vacios");
        for (JsonNode item : cuerpo) {
            validar(spec, definicion, item, operacion);
        }
    }

    private static void validar(JsonNode spec, String definicion, JsonNode item, String contexto) {
        JsonNode propiedades = spec.get("definitions").get(definicion).get("properties");
        Set<String> esperadas = new TreeSet<>();
        propiedades.propertyNames().forEach(esperadas::add);
        Set<String> recibidas = new TreeSet<>();
        item.propertyNames().forEach(recibidas::add);
        assertTrue(item.isObject(), contexto + ": item debe ser objeto");
        assertEquals(esperadas, recibidas, contexto + ": claves de " + definicion + " no coinciden con el spec");
        for (String nombre : esperadas) {
            JsonNode definicionPropiedad = propiedades.get(nombre);
            JsonNode valor = item.get(nombre);
            String tipo = definicionPropiedad.get("type").asString();
            switch (tipo) {
                case "integer" -> assertTrue(valor.isIntegralNumber(), contexto + "." + nombre + " debe ser integer");
                case "string" -> assertTrue(valor.isString(), contexto + "." + nombre + " debe ser string");
                case "array" -> {
                    assertTrue(valor.isArray(), contexto + "." + nombre + " debe ser array");
                    String ref = definicionPropiedad.get("items").get("$ref").asString();
                    String subdefinicion = ref.substring(ref.lastIndexOf('/') + 1);
                    for (JsonNode sub : valor) {
                        validar(spec, subdefinicion, sub, contexto + "." + nombre);
                    }
                }
                default -> throw new IllegalStateException("tipo del spec no contemplado: " + tipo);
            }
        }
    }

    private static JsonNode spec() throws IOException {
        Path archivo = Path.of("..", "docs", "inventory", "specs", "guarani_v2.json");
        return JSON.readTree(Files.readString(archivo));
    }
}
