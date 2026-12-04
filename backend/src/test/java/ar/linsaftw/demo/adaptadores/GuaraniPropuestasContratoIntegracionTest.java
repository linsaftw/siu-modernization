package ar.linsaftw.demo.adaptadores;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Contrato del grupo propuestas-planes-notificaciones (v1 y v2). Cada operacion responde solo con los
 * codigos que declara el spec, y las claves del cuerpo son las del spec. Datos sinteticos.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniPropuestasContratoIntegracionTest {

    private static final ObjectMapper JSON = new ObjectMapper();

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
    void listadoDePropuestasV1CumpleElContratoYOrdenaPorNombre() throws Exception {
        Respuesta r = cliente().enviarAnonimo("GET", "/guarani/rest/v1/propuestas-formativas", null);
        assertEquals(200, r.estado());
        JsonNode lista = JSON.readTree(r.cuerpo());
        assertTrue(lista.size() >= 2);
        assertClaves("v1", "Propuesta", lista.get(0));
        assertEquals("Curso sintetico de Redes", lista.get(0).get("nombre").asString(),
                "orden por defecto +propuesta_nombre");
    }

    @Test
    void propuestaPorIdV1V2Y404() throws Exception {
        Respuesta v1 = cliente().enviarAnonimo("GET", "/guarani/rest/v1/propuestas-formativas/1001", null);
        assertEquals(200, v1.estado());
        assertClaves("v1", "Propuesta", JSON.readTree(v1.cuerpo()));

        Respuesta v2 = cliente().enviarAnonimo("GET", "/guarani/rest/v2/propuestas-formativas/1001", null);
        assertEquals(200, v2.estado());
        assertClaves("v2", "Propuesta", JSON.readTree(v2.cuerpo()));

        Respuesta no = cliente().enviarAnonimo("GET", "/guarani/rest/v1/propuestas-formativas/999999", null);
        assertEquals(404, no.estado());
        assertEquals("COMPAT_RECURSO_NO_EXISTE", JSON.readTree(no.cuerpo()).get("codigo").asString());
    }

    @Test
    void filtroConCondicionDesconocidaResponde400ConCodigoPropio() throws Exception {
        Respuesta r = cliente().enviarAnonimo("GET",
                "/guarani/rest/v1/propuestas-formativas?propuesta_nombre=rareza;x", null);
        assertEquals(400, r.estado());
        assertEquals("COMPAT_SOLICITUD_INVALIDA", JSON.readTree(r.cuerpo()).get("codigo").asString());
    }

    @Test
    void filtroContieneReduceLaLista() throws Exception {
        Respuesta r = cliente().enviarAnonimo("GET",
                "/guarani/rest/v1/propuestas-formativas?propuesta_nombre=contiene;redes", null);
        assertEquals(200, r.estado());
        assertEquals(1, JSON.readTree(r.cuerpo()).size());
    }

    @Test
    void planesVersionesYSusActividades() throws Exception {
        Respuesta planes = cliente().enviarAnonimo("GET", "/guarani/rest/v2/planes-versiones", null);
        assertEquals(200, planes.estado());
        JsonNode lista = JSON.readTree(planes.cuerpo());
        assertTrue(lista.size() >= 1);
        assertClaves("v2", "PlanVersion", lista.get(0));

        Respuesta act = cliente().enviarAnonimo("GET", "/guarani/rest/v1/planes-versiones/2001/actividades", null);
        assertEquals(200, act.estado());
        assertClaves("v1", "Actividades", JSON.readTree(act.cuerpo()).get(0));

        Respuesta no = cliente().enviarAnonimo("GET", "/guarani/rest/v2/planes-versiones/999999/actividades", null);
        assertEquals(404, no.estado());
    }

    @Test
    void notificacionDePagoEsIdempotenteY404SiNoExisteLaTransaccion() {
        String ok = "{\"transaccion\":9001,\"estado\":\"V\",\"concepto\":\"C\"}";
        assertEquals(201, cliente().enviarAnonimo("POST", "/guarani/rest/v1/notificaciones-pagos", ok).estado());
        assertEquals(201, cliente().enviarAnonimo("POST", "/guarani/rest/v1/notificaciones-pagos", ok).estado(),
                "repetir la misma notificacion responde igual");
        assertEquals(404, cliente().enviarAnonimo("POST", "/guarani/rest/v2/notificaciones-pagos",
                "{\"transaccion\":1,\"estado\":\"V\",\"concepto\":\"C\"}").estado());
        assertEquals(400, cliente().enviarAnonimo("POST", "/guarani/rest/v2/notificaciones-pagos",
                "{\"transaccion\":9001,\"estado\":\"X\",\"concepto\":\"C\"}").estado());
    }

    @Test
    void morososV1YV2SinCsrfNiSesionYValidacion() {
        String cuerpo = "{\"fecha\":\"2027-03-15\",\"transacciones\":[9002,9003]}";
        assertEquals(201, cliente().enviarAnonimo("POST", "/guarani/rest/v1/morosos", cuerpo).estado());
        assertEquals(201, cliente().enviarAnonimo("POST", "/guarani/rest/v2/morosos", cuerpo).estado());
        assertEquals(400, cliente().enviarAnonimo("POST", "/guarani/rest/v2/morosos",
                "{\"transacciones\":[9002]}").estado());
        assertEquals(400, cliente().enviarAnonimo("POST", "/guarani/rest/v1/morosos",
                "{\"fecha\":\"15/03/2027\",\"transacciones\":[9002]}").estado());
    }

    private static void assertClaves(String version, String definicion, JsonNode nodo) {
        JsonNode props = GuaraniPrueba.spec(version).get("definitions").get(definicion).get("properties");
        Set<String> declaradas = new HashSet<>();
        props.propertyNames().forEach(declaradas::add);
        nodo.propertyNames().forEach(c -> assertTrue(declaradas.contains(c),
                definicion + " " + version + " clave no declarada en el spec: " + c));
    }
}
