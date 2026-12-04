package ar.linsaftw.demo.adaptadores.personas;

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
 * Contrato Guarani del grupo personas-docentes-alumnos. Las claves esperadas salen del spec publico
 * (docs/inventory/specs/guarani_v1.json y guarani_v2.json), no de constantes del adaptador. Cada caso verifica
 * codigo de estado y forma (claves de cada definicion). Datos sinteticos.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniPersonasContratoIntegracionTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        PostgresPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    @Test
    void grupoPersonasDocentesAlumnosEnV1() throws Exception {
        verificarGrupo("v1");
    }

    @Test
    void grupoPersonasDocentesAlumnosEnV2() throws Exception {
        verificarGrupo("v2");
    }

    private void verificarGrupo(String version) throws Exception {
        JsonNode spec = spec(version);
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        String base = "/guarani/rest/" + version;

        // Personas
        Respuesta contactos = cliente.enviar("GET", base + "/personas", null, null, null);
        assertEquals(200, contactos.estado(), version + " /personas");
        assertFormaLista(spec, "Contacto", JSON.readTree(contactos.cuerpo()), version + " /personas");
        assertEquals(4, JSON.readTree(contactos.cuerpo()).size(), version + " /personas cuenta");

        Respuesta filtrada = cliente.enviar("GET",
                base + "/personas?tipo_documento=1&numero_documento=30111222", null, null, null);
        assertEquals(200, filtrada.estado());
        assertEquals(1, JSON.readTree(filtrada.cuerpo()).size(), version + " filtro persona");

        assertProblema(cliente.enviar("GET", base + "/personas?tipo_documento=x", null, null, null),
                400, version + " /personas tipo invalido");

        Respuesta agenda = cliente.enviar("GET", base + "/personas/1/agenda", null, null, null);
        assertEquals(200, agenda.estado(), version + " agenda");
        assertFormaLista(spec, "Agenda", JSON.readTree(agenda.cuerpo()), version + " agenda");
        assertEquals(2, JSON.readTree(agenda.cuerpo()).size(), version + " agenda cuenta");

        Respuesta agendaDia = cliente.enviar("GET", base + "/personas/1/agenda?fecha=2027-03-10", null, null, null);
        assertEquals(1, JSON.readTree(agendaDia.cuerpo()).size(), version + " agenda por fecha");

        assertProblema(cliente.enviar("GET", base + "/personas/1/agenda?fecha=10-03-2027", null, null, null),
                400, version + " agenda fecha invalida");
        assertProblema(cliente.enviar("GET", base + "/personas/999/agenda", null, null, null),
                404, version + " agenda persona inexistente");

        Respuesta historia = cliente.enviar("GET",
                base + "/personas/1/datosanalitico?codigo_titulo_araucano=TIT-SINT-001", null, null, null);
        assertEquals(200, historia.estado(), version + " datosanalitico");
        assertFormaLista(spec, "Historia", JSON.readTree(historia.cuerpo()), version + " datosanalitico");
        assertEquals(2, JSON.readTree(historia.cuerpo()).size(), version + " datosanalitico cuenta");

        Respuesta personales = cliente.enviar("GET", base + "/personas/1/datospersonales", null, null, null);
        assertEquals(200, personales.estado(), version + " datospersonales");
        assertFormaLista(spec, "Persona", JSON.readTree(personales.cuerpo()), version + " datospersonales");

        // Docentes
        Respuesta docentes = cliente.enviar("GET", base + "/docentes", null, null, null);
        assertEquals(200, docentes.estado(), version + " /docentes");
        assertFormaLista(spec, "Docente", JSON.readTree(docentes.cuerpo()), version + " /docentes");
        assertEquals(3, JSON.readTree(docentes.cuerpo()).size(), version + " /docentes cuenta");

        Respuesta pagina = cliente.enviar("GET", base + "/docentes?limit=2&page=2", null, null, null);
        assertEquals(1, JSON.readTree(pagina.cuerpo()).size(), version + " /docentes pagina 2");

        assertProblema(cliente.enviar("GET", base + "/docentes?order=zzz", null, null, null),
                400, version + " /docentes order invalido");

        Respuesta docente = cliente.enviar("GET", base + "/docentes/101", null, null, null);
        assertEquals(200, docente.estado(), version + " docente");
        assertClaves(spec, "Docente", JSON.readTree(docente.cuerpo()), version + " docente");
        assertProblema(cliente.enviar("GET", base + "/docentes/999", null, null, null), 404,
                version + " docente inexistente");

        Respuesta comisiones = cliente.enviar("GET", base + "/docentes/101/comisiones", null, null, null);
        assertEquals(200, comisiones.estado(), version + " comisiones");
        JsonNode itemsComisiones = JSON.readTree(comisiones.cuerpo());
        assertFormaLista(spec, "ResponsabilidadComision", itemsComisiones, version + " comisiones");
        assertClaves(spec, "Comision", itemsComisiones.get(0).get("comision"), version + " comision anidada");

        Respuesta mesas = cliente.enviar("GET", base + "/docentes/101/mesas", null, null, null);
        assertEquals(200, mesas.estado(), version + " mesas");
        JsonNode itemsMesas = JSON.readTree(mesas.cuerpo());
        assertFormaLista(spec, "RolLlamadoMesa", itemsMesas, version + " mesas");
        assertClaves(spec, "LlamadoMesa", itemsMesas.get(0).get("llamado_mesa"), version + " llamado anidado");

        // Alumnos
        Respuesta alumno = cliente.enviar("GET",
                base + "/alumnos?tipo_documento=1&numero_documento=30111222", null, null, null);
        assertEquals(200, alumno.estado(), version + " alumno");
        assertClaves(spec, "Alumno", JSON.readTree(alumno.cuerpo()), version + " alumno");
        assertProblema(cliente.enviar("GET", base + "/alumnos?tipo_documento=1", null, null, null), 400,
                version + " alumno sin documento");
        assertProblema(cliente.enviar("GET",
                base + "/alumnos?tipo_documento=1&numero_documento=31222333", null, null, null), 404,
                version + " persona que no es alumno");

        // GAP declarado: certificados sin fuente publica, queda en 501 del catch-all.
        Respuesta certificado = cliente.enviar("GET", base + "/alumnos/1/certificados/2", null, null, null);
        assertEquals(501, certificado.estado(), version + " certificados es GAP");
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
