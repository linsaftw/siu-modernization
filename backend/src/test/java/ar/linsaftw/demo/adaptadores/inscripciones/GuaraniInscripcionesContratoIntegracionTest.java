package ar.linsaftw.demo.adaptadores.inscripciones;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.PostgresPrueba;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Contrato Guarani del grupo inscripciones-convocatorias: para cada GET implementado compara estado 200,
 * forma de la respuesta (array) y, por cada elemento, las claves y tipos contra la definicion del spec
 * publico. Datos sinteticos; conforme a la forma del contrato, no drop-in de Guarani real.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniInscripcionesContratoIntegracionTest {

    /** Operaciones implementadas del grupo: version, ruta del spec, y definicion del item (sin ruta de params). */
    private static final List<Implementada> IMPLEMENTADAS = List.of(
            new Implementada("v1", "/convocatorias", "Convocatoria"),
            new Implementada("v2", "/convocatorias", "Convocatoria"),
            new Implementada("v1", "/inscripciones", "Inscripcion"),
            new Implementada("v2", "/inscripciones", "Inscripcion"),
            new Implementada("v1", "/inscripciones-mesas", "InscripcionMesa"),
            new Implementada("v2", "/inscripciones-mesas", "InscripcionMesa"),
            new Implementada("v1", "/preinscriptos", "Preinscripto"),
            new Implementada("v2", "/preinscriptos", "Preinscripto"),
            new Implementada("v2", "/licencias-estudiantiles", "LicenciaEstudiantil"));

    private static final ObjectMapper JSON = new ObjectMapper();

    record Implementada(String version, String ruta, String definicion) {
    }

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        PostgresPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    @Test
    void cadaGetImplementadoRespondeLaFormaDelSpec() throws Exception {
        HttpClient cliente = HttpClient.newHttpClient();
        for (Implementada op : IMPLEMENTADAS) {
            JsonNode spec = spec(op.version());
            JsonNode definicion = spec.get("definitions").get(op.definicion());
            JsonNode respuesta = JSON.readTree(get(cliente, "/guarani/rest/" + op.version() + op.ruta()));
            String clave = op.version() + " GET " + op.ruta();
            assertTrue(respuesta.isArray(), "debe ser array: " + clave);
            assertTrue(respuesta.size() > 0, "datos sinteticos no vacios: " + clave);
            for (JsonNode item : respuesta) {
                verificarItem(clave, definicion.get("properties"), item);
            }
        }
    }

    @Test
    void laOperacionSinDatosDeFiltroNoDevuelveFormaErronea() throws Exception {
        HttpClient cliente = HttpClient.newHttpClient();
        JsonNode vacio = JSON.readTree(get(cliente, "/guarani/rest/v1/preinscriptos?usuario=no-existe"));
        assertTrue(vacio.isArray() && vacio.size() == 0, "filtro sin coincidencias debe responder []");
    }

    @Test
    void rutaCercanaAOperacionDelSpecResponde404() throws Exception {
        // Antes: probe 501 sobre /alumnos-pasivos (ya implementado en el grupo alumnos). Ruta inexistente: 404.
        HttpResponse<String> r = enviar(HttpClient.newHttpClient(),
                "GET", "/guarani/rest/v2/alumnos-pasivos-no-existe");
        assertEquals(404, r.statusCode());
        assertEquals("COMPAT_RUTA_NO_EXISTE", JSON.readTree(r.body()).get("codigo").asString());
    }

    private void verificarItem(String clave, JsonNode propiedades, JsonNode item) {
        assertTrue(item.isObject(), "item debe ser objeto: " + clave);
        Set<String> esperadas = new java.util.HashSet<>();
        propiedades.propertyNames().forEach(esperadas::add);
        Set<String> recibidas = new java.util.HashSet<>();
        item.propertyNames().forEach(recibidas::add);
        assertEquals(esperadas, recibidas, "claves distintas al spec en " + clave);
        for (String nombre : esperadas) {
            String tipo = propiedades.get(nombre).get("type").asString();
            JsonNode valor = item.get(nombre);
            switch (tipo) {
                case "integer" -> assertTrue(valor.isNumber(), clave + "." + nombre + " debe ser integer");
                case "string" -> assertTrue(valor.isString(), clave + "." + nombre + " debe ser string");
                case "array" -> assertTrue(valor.isArray(), clave + "." + nombre + " debe ser array");
                default -> throw new IllegalStateException("tipo del spec no contemplado: " + tipo);
            }
        }
    }

    private static JsonNode spec(String version) throws IOException {
        Path archivo = Path.of("..", "docs", "inventory", "specs", "guarani_" + version + ".json");
        return JSON.readTree(Files.readString(archivo));
    }

    private String get(HttpClient cliente, String ruta) throws Exception {
        HttpResponse<String> r = enviar(cliente, "GET", ruta);
        assertEquals(200, r.statusCode(), "estado 200 esperado en " + ruta + ": " + r.body());
        return r.body();
    }

    private HttpResponse<String> enviar(HttpClient cliente, String metodo, String ruta) throws Exception {
        return cliente.send(HttpRequest.newBuilder(URI.create("http://localhost:" + puerto + ruta))
                .header("Authorization", ar.linsaftw.demo.soporte.ClienteAccesoPrueba.basic(ar.linsaftw.demo.soporte.ClienteAccesoPrueba.USUARIO_GUARANI_PRUEBA, ar.linsaftw.demo.soporte.ClienteAccesoPrueba.CLAVE_GUARANI_PRUEBA))
                .method(metodo, HttpRequest.BodyPublishers.noBody()).build(),
                HttpResponse.BodyHandlers.ofString());
    }
}
