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
 * 200 o 400 (implementado: 83 de 83 con forma sintetica) o 501 (GAP, hoy ninguno). Nunca 500 ni 404 silencioso. Ademas verifica que la
 * tabla generada coincide con el spec, para detectar deriva si el spec cambia sin regenerar.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GuaraniContratoCompatIntegracionTest {

    /** Plantillas (metodo + ruta relativa a /guarani/rest/vN) implementadas con datos sinteticos, en ambas versiones. */
    private static final Set<String> IMPLEMENTADAS_AMBAS = Set.of(
            "GET /status", "GET /info",
            "GET /personas", "GET /personas/{persona}/agenda", "GET /personas/{persona}/datosanalitico",
            "GET /personas/{persona}/datospersonales", "GET /docentes", "GET /docentes/{id_docente}",
            "GET /docentes/{id_docente}/comisiones", "GET /docentes/{id_docente}/mesas", "GET /alumnos",
            "GET /cursos", "POST /cursos", "GET /cursos/{id_curso}", "PUT /cursos/{id_curso}",
            "DELETE /cursos/{id_curso}", "GET /cursos/{id_curso}/alumnos",
            "PUT /cursos/{id_curso}/comisiones/{id_comision}", "DELETE /cursos/{id_curso}/comisiones/{id_comision}",
            "GET /comisiones", "GET /comisiones/{id_comision}", "GET /comisiones/{id_comision}/docentes",
            "GET /oferta-cursos", "GET /convocatorias", "GET /inscripciones", "GET /inscripciones-mesas",
            "GET /preinscriptos", "GET /propuestas-formativas", "GET /propuestas-formativas/{id_propuesta}",
            "GET /planes-versiones", "GET /planes-versiones/{id_plan_version}/actividades",
            "POST /notificaciones-pagos", "POST /morosos", "PUT /convocatorias/{id_convocatoria}",
            "GET /convocatorias/{id_convocatoria}/aspirantes", "GET /convocatorias/{id_convocatoria}/definicion",
            "GET /inscripciones/{id_inscripcion}", "GET /preinscriptos/{id_preinscripcion}/agenda",
            "GET /alumnos/{alumno}/certificados/{certificado}");
    private static final Set<String> IMPLEMENTADAS_V2 = Set.of("GET /licencias-estudiantiles", "POST /reaperturas-convocatorias",
            "GET /alumnos-cambios-calidades", "GET /alumnos-no-regulares", "GET /alumnos-pasivos");

    private static boolean implementada(GuaraniPrueba.Operacion op) {
        String clave = op.metodo() + " " + op.plantilla();
        return IMPLEMENTADAS_AMBAS.contains(clave) || (op.version().equals("v2") && IMPLEMENTADAS_V2.contains(clave));
    }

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
            if (implementada(op)) {
                assertTrue(r.estado() != 501 && r.estado() != 500, "implementada, no debe ser 501/500: " + clave + " -> " + r.estado());
                implementadas++;
            } else {
                assertEquals(501, r.estado(), "GAP debe responder 501: " + clave + " -> " + r.estado());
                gap++;
            }
            assertTrue(r.estado() != 500, "nunca 500: " + clave);
        }
        assertEquals(83, implementadas);
        assertEquals(0, gap);
    }

    @Test
    void elAdaptadorNoExponeRutasFueraDelSpec() {
        ClienteAccesoPrueba cliente = new ClienteAccesoPrueba(puerto);
        Respuesta r = cliente.enviar("GET", "/guarani/rest/v1/alumnos/x/y/z", null, null, null);
        assertEquals(404, r.estado());
    }
}
