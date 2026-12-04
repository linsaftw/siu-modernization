package ar.linsaftw.demo.adaptadores;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import java.util.ArrayList;
import java.util.List;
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
 * Contrato del grupo cursos-comisiones-oferta contra el spec publico (v1 y v2). Cada respuesta debe tener un
 * estado que el spec declara para esa operacion, y las claves y tipos primitivos del cuerpo deben existir en
 * la definicion del spec. Datos sinteticos: no es drop-in de Guarani real.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniCursosContratoIntegracionTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    /** Operaciones del grupo (metodo y plantilla tal como figuran en el spec). Iguales en v1 y v2. */
    static final List<String> GRUPO = List.of(
            "GET /comisiones", "GET /comisiones/{id_comision}", "GET /comisiones/{id_comision}/docentes",
            "GET /cursos", "POST /cursos", "GET /cursos/{id_curso}", "PUT /cursos/{id_curso}",
            "DELETE /cursos/{id_curso}", "GET /cursos/{id_curso}/alumnos",
            "PUT /cursos/{id_curso}/comisiones/{id_comision}",
            "DELETE /cursos/{id_curso}/comisiones/{id_comision}", "GET /oferta-cursos");

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        GuaraniPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    private final Set<String> cubiertas = new TreeSet<>();

    @Test
    void v1CubreElGrupoConEstadosYFormaDelSpec() throws Exception {
        escenario("v1");
        assertCubreGrupo("v1");
    }

    @Test
    void v2CubreElGrupoConEstadosYFormaDelSpec() throws Exception {
        escenario("v2");
        assertCubreGrupo("v2");
    }

    private void escenario(String v) throws Exception {
        int externo = "v1".equals(v) ? 5001 : 5002;
        String altaValida = "{\"plataforma\":1,\"id_curso_externo\":" + externo + "}";

        Respuesta creado = llamar(v, "POST", "/cursos", "/cursos", altaValida);
        assertEquals(201, creado.estado());
        int id = JSON.readTree(creado.cuerpo()).get("id_curso").asInt();
        String curso = "/cursos/" + id;

        llamar(v, "POST", "/cursos", "/cursos", altaValida);
        llamar(v, "POST", "/cursos", "/cursos", "{\"plataforma\":99,\"id_curso_externo\":7}");
        llamar(v, "POST", "/cursos", "/cursos", null);

        Respuesta lista = llamar(v, "GET", "/cursos", "/cursos?limit=2&order=-id_curso");
        assertEquals(200, lista.estado());
        assertTamanio(lista, 2);
        llamar(v, "GET", "/cursos", "/cursos?plataforma=2");

        assertEquals(200, llamar(v, "GET", "/cursos/{id_curso}", curso).estado());
        assertEquals(404, llamar(v, "GET", "/cursos/{id_curso}", "/cursos/999999").estado());

        assertEquals(204, llamar(v, "PUT", "/cursos/{id_curso}", curso,
                "{\"plataforma\":2,\"id_curso_externo\":" + (externo + 100) + "}").estado());
        assertEquals(404, llamar(v, "PUT", "/cursos/{id_curso}", "/cursos/999999",
                "{\"plataforma\":2,\"id_curso_externo\":1}").estado());
        llamar(v, "PUT", "/cursos/{id_curso}", curso, null);

        assertEquals(204, llamar(v, "PUT", "/cursos/{id_curso}/comisiones/{id_comision}",
                curso + "/comisiones/101").estado());
        assertEquals(404, llamar(v, "PUT", "/cursos/{id_curso}/comisiones/{id_comision}",
                curso + "/comisiones/999").estado());

        Respuesta alumnos = llamar(v, "GET", "/cursos/{id_curso}/alumnos", curso + "/alumnos");
        assertEquals(200, alumnos.estado());
        assertTamanio(alumnos, 2);

        assertEquals(204, llamar(v, "DELETE", "/cursos/{id_curso}/comisiones/{id_comision}",
                curso + "/comisiones/101").estado());
        assertEquals(404, llamar(v, "DELETE", "/cursos/{id_curso}/comisiones/{id_comision}",
                curso + "/comisiones/101").estado());

        assertEquals(204, llamar(v, "DELETE", "/cursos/{id_curso}", curso).estado());
        assertEquals(404, llamar(v, "GET", "/cursos/{id_curso}", curso).estado());
        assertEquals(404, llamar(v, "DELETE", "/cursos/{id_curso}", curso).estado());

        Respuesta comisiones = llamar(v, "GET", "/comisiones",
                "/comisiones?limit=2&con_docentes=1&con_horarios=1");
        assertEquals(200, comisiones.estado());
        assertTamanio(comisiones, 2);
        assertTamanio(llamar(v, "GET", "/comisiones", "/comisiones?actividad=introduccion"), 2);
        assertEquals(200, llamar(v, "GET", "/comisiones/{id_comision}", "/comisiones/101").estado());
        assertEquals(404, llamar(v, "GET", "/comisiones/{id_comision}", "/comisiones/999").estado());
        assertEquals(200, llamar(v, "GET", "/comisiones/{id_comision}/docentes",
                "/comisiones/101/docentes").estado());
        assertEquals(404, llamar(v, "GET", "/comisiones/{id_comision}/docentes",
                "/comisiones/999/docentes").estado());

        assertTamanio(llamar(v, "GET", "/oferta-cursos", "/oferta-cursos"), 3);
        assertTamanio(llamar(v, "GET", "/oferta-cursos", "/oferta-cursos?inscripcion_vigente=0"), 1);
    }

    /** Envia la peticion, valida estado contra el spec y forma del cuerpo; registra la operacion cubierta. */
    private Respuesta llamar(String v, String metodo, String plantilla, String ruta) throws Exception {
        return llamar(v, metodo, plantilla, ruta, null);
    }

    private Respuesta llamar(String v, String metodo, String plantilla, String ruta, String cuerpo)
            throws Exception {
        Respuesta r = new ClienteAccesoPrueba(puerto).enviar(metodo, "/guarani/rest/" + v + ruta, cuerpo,
                null, null);
        JsonNode operacion = operacionDelSpec(v, metodo, plantilla);
        JsonNode declarados = operacion.get("responses");
        assertNotNull(declarados.get(String.valueOf(r.estado())),
                v + " " + metodo + " " + plantilla + " respondio " + r.estado()
                        + ", no declarado en el spec: " + nombres(declarados));
        verificarForma(v, operacion, r);
        cubiertas.add(v + " " + metodo + " " + plantilla);
        return r;
    }

    private void verificarForma(String v, JsonNode operacion, Respuesta r) throws Exception {
        JsonNode schema = operacion.get("responses").get(String.valueOf(r.estado())).get("schema");
        if (schema == null || r.cuerpo() == null || r.cuerpo().isBlank()) {
            return;
        }
        JsonNode cuerpo = JSON.readTree(r.cuerpo());
        boolean esLista = schema.get("items") != null;
        JsonNode modelo = esLista ? schema.get("items") : schema;
        String definicion = modelo.get("$ref").asString().replace("#/definitions/", "");
        JsonNode props = GuaraniPrueba.spec(v).get("definitions").get(definicion).get("properties");
        if (esLista) {
            assertTrue(cuerpo.isArray(), v + " " + r.estado() + " debe ser lista");
        }
        List<JsonNode> objetos = new ArrayList<>();
        if (cuerpo.isArray()) {
            cuerpo.forEach(objetos::add);
        } else {
            objetos.add(cuerpo);
        }
        for (JsonNode objeto : objetos) {
            objeto.propertyNames().forEach(clave -> {
                JsonNode prop = props.get(clave);
                assertNotNull(prop, definicion + " no declara la clave " + clave + " en v" + v);
                JsonNode tipo = prop.get("type");
                if (tipo != null) {
                    JsonNode valor = objeto.get(clave);
                    String t = tipo.asString();
                    boolean ok = switch (t) {
                        case "integer" -> valor.isNumber();
                        case "string" -> valor.isString();
                        case "array" -> valor.isArray();
                        default -> true;
                    };
                    assertTrue(ok, definicion + "." + clave + " debe ser " + t);
                }
            });
        }
    }

    private static JsonNode operacionDelSpec(String v, String metodo, String plantilla) {
        JsonNode operacion = GuaraniPrueba.spec(v).get("paths").get(plantilla)
                .get(metodo.toLowerCase());
        assertNotNull(operacion, "operacion ausente en el spec v" + v + ": " + metodo + " " + plantilla);
        return operacion;
    }

    private static void assertTamanio(Respuesta r, int esperado) throws Exception {
        assertEquals(esperado, JSON.readTree(r.cuerpo()).size(), "tamanio de lista: " + r.cuerpo());
    }

    private static String nombres(JsonNode nodo) {
        List<String> claves = new ArrayList<>();
        nodo.propertyNames().forEach(claves::add);
        return String.join(",", claves);
    }

    private void assertCubreGrupo(String v) {
        for (String op : GRUPO) {
            String[] partes = op.split(" ", 2);
            assertTrue(cubiertas.contains(v + " " + partes[0] + " " + partes[1]), "sin cubrir: " + v + " " + op);
        }
        assertEquals(GRUPO.size(), cubiertas.stream().filter(c -> c.startsWith(v + " ")).count(),
                "operaciones del grupo en " + v);
    }
}
