package ar.linsaftw.demo.adaptadores;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Contrato: recorre TODOS los paths y metodos de guarani_v1.json y guarani_v2.json. Cada uno responde
 * 200 (implementado: solo status e info) o 501 (GAP). Nunca 500 ni 404 silencioso. Ademas verifica que la
 * tabla generada coincide con el spec, para detectar deriva si el spec cambia sin regenerar.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniContratoCompatIntegracionTest {

    private static final Set<String> IMPLEMENTADAS = Set.of("GET /guarani/rest/v1/status",
            "GET /guarani/rest/v1/info", "GET /guarani/rest/v2/status", "GET /guarani/rest/v2/info");

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        GuaraniPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    @Test
    void laTablaGeneradaCoincideConLosDosSpecs() {
        List<GuaraniPrueba.Operacion> spec = GuaraniPrueba.todasLasOperaciones();
        Set<String> enSpec = spec.stream().map(o -> o.version() + " " + o.metodo() + " " + o.ruta())
                .collect(Collectors.toSet());
        Set<String> enTabla = RutasGuarani.TODAS.stream()
                .map(r -> r.version() + " " + r.metodo() + " " + r.ruta())
                .collect(Collectors.toSet());
        assertEquals(83, spec.size(), "39 operaciones de v1 y 44 de v2");
        assertEquals(enSpec, enTabla, "RutasGuarani.java desactualizado: correr scripts/compat/generar-rutas-guarani.sh");
    }

    @Test
    void todaLaOperacionDelSpecResponde200ParaImplementadasYSinoResponde501() {
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        int implementadas = 0;
        int gap = 0;
        for (GuaraniPrueba.Operacion op : GuaraniPrueba.todasLasOperaciones()) {
            String clave = op.metodo() + " " + op.ruta();
            String ruta = GuaraniPrueba.instanciar(op.ruta());
            Respuesta r = cliente.enviar(op.metodo(), ruta, null, null, null);
            if (IMPLEMENTADAS.contains(clave)) {
                assertEquals(200, r.estado(), "debe responder 200: " + clave);
                implementadas++;
            } else {
                assertEquals(501, r.estado(), "GAP debe responder 501: " + clave + " -> " + r.estado());
                gap++;
            }
            assertTrue(r.estado() != 500, "nunca 500: " + clave);
        }
        assertEquals(4, implementadas);
        assertEquals(79, gap);
    }

    @Test
    void elAdaptadorNoExponeRutasFueraDelSpec() {
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        Respuesta r = cliente.enviar("GET", "/guarani/rest/v1/alumnos/x/y/z", null, null, null);
        assertEquals(404, r.estado());
    }
}
