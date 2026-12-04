package ar.linsaftw.demo.preinscripcion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.jayway.jsonpath.JsonPath;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.ObjectMapper;

/**
 * Flujo HTTP completo contra PostgreSQL 17 real (Testcontainers). Cada prueba usa un titular propio para
 * no depender del orden de ejecución.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PreinscripcionPostgresConfiguracion.class)
class PreinscripcionApiIntegracionTest {

    private static final String BASE = "/api/demo/v1/preinscripcion/borradores";
    private static final String PERIODO = "2027-1";
    private static final String PROGRAMA = "PROG-SINT-01";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    @Test
    void crearEsIdempotentePorPeriodoYPrograma() throws Exception {
        String titular = "aspirante-idempotente";
        MvcResult primera = crear(titular);
        assertThat(primera.getResponse().getStatus()).isEqualTo(201);
        MvcResult segunda = crear(titular);
        assertThat(segunda.getResponse().getStatus()).isEqualTo(200);
        assertThat(idDe(segunda)).isEqualTo(idDe(primera));
        assertThat(mvc.perform(get(BASE).with(user(titular))).andReturn().getResponse().getContentAsString())
                .contains(idDe(primera));
    }

    @Test
    void autosaveConVersionVieja_devuelveConflictoConVersionActual() throws Exception {
        String titular = "aspirante-version";
        String id = idDe(crear(titular));

        MvcResult ok = guardar(titular, id, "datos_personales", 0, Map.of("apellido", "Pérez", "nombre", "Lucía"));
        assertThat(ok.getResponse().getStatus()).isEqualTo(200);
        assertThat(versionDe(ok)).isEqualTo(1L);

        MvcResult viejo = guardar(titular, id, "datos_personales", 0, Map.of("fecha_nacimiento", "1990-05-14"));
        assertThat(viejo.getResponse().getStatus()).isEqualTo(409);
        assertThat(((Number) JsonPath.read(body(viejo), "$.versionActual")).longValue()).isEqualTo(1L);
    }

    @Test
    void camposDeDistintosPasosSeFusionanSinPerderse() throws Exception {
        String titular = "aspirante-fusion";
        String id = idDe(crear(titular));

        long version = versionDe(guardar(titular, id, "datos_personales", 0, Map.of("apellido", "Pérez")));
        version = versionDe(guardar(titular, id, "contacto", version, Map.of("localidad", "Ciudad Demo")));
        MvcResult lectura = mvc.perform(get(BASE + "/" + id).with(user(titular))).andReturn();

        assertThat(lectura.getResponse().getStatus()).isEqualTo(200);
        assertThat(JsonPath.<String>read(body(lectura), "$.campos.apellido")).isEqualTo("Pérez");
        assertThat(JsonPath.<String>read(body(lectura), "$.campos.localidad")).isEqualTo("Ciudad Demo");
        assertThat(versionDe(lectura)).isEqualTo(2L);
    }

    @Test
    void formatoInvalidoSeRechazaYNoSeGuarda() throws Exception {
        String titular = "aspirante-validacion";
        String id = idDe(crear(titular));

        MvcResult r = guardar(titular, id, "contacto", 0, Map.of("email", "no-es-correo-xyz"));
        assertThat(r.getResponse().getStatus()).isEqualTo(422);
        assertThat(JsonPath.<String>read(body(r), "$.errores.email")).isNotBlank();

        MvcResult lectura = mvc.perform(get(BASE + "/" + id).with(user(titular))).andReturn();
        assertThat(body(lectura)).doesNotContain("no-es-correo-xyz");
        assertThat(versionDe(lectura)).isEqualTo(0L);
    }

    @Test
    void reanudarDevuelveCamposPasosPendientesYVersion() throws Exception {
        String titular = "aspirante-reanudar";
        String id = idDe(crear(titular));
        guardar(titular, id, "datos_personales", 0, Map.of("apellido", "Gómez"));

        MvcResult reanudado = mvc.perform(get(BASE).with(user(titular))).andReturn();
        assertThat(reanudado.getResponse().getStatus()).isEqualTo(200);
        assertThat(body(reanudado)).contains(id);

        MvcResult detalle = mvc.perform(get(BASE + "/" + id).with(user(titular))).andReturn();
        assertThat(JsonPath.<String>read(body(detalle), "$.estado")).isEqualTo("BORRADOR");
        assertThat(JsonPath.<Boolean>read(body(detalle), "$.listoParaEnviar")).isFalse();
        assertThat(JsonPath.<java.util.List<String>>read(body(detalle), "$.pasos[0].pendientes"))
                .contains("nombre", "numero_documento");
    }

    @Test
    void enviarValidaCompletitudYDevuelveConfirmacionSinDobleEnvio() throws Exception {
        String titular = "aspirante-envio";
        String id = idDe(crear(titular));
        long version = completarBorrador(titular, id);

        MvcResult primero = enviar(titular, id, version);
        assertThat(primero.getResponse().getStatus()).isEqualTo(200);
        String codigo = JsonPath.read(body(primero), "$.confirmacion.codigo");
        assertThat(codigo).startsWith("PRE-2");
        assertThat(JsonPath.<Boolean>read(body(primero), "$.reenvio")).isFalse();

        MvcResult segundo = enviar(titular, id, version);
        assertThat(segundo.getResponse().getStatus()).isEqualTo(200);
        assertThat(JsonPath.<String>read(body(segundo), "$.confirmacion.codigo")).isEqualTo(codigo);
        assertThat(JsonPath.<Boolean>read(body(segundo), "$.reenvio")).isTrue();

        MvcResult tardio = enviar(titular, id, version + 7);
        assertThat(JsonPath.<String>read(body(tardio), "$.confirmacion.codigo")).isEqualTo(codigo);

        MvcResult cambioPostEnvio = guardar(titular, id, "contacto", version, Map.of("localidad", "Otra"));
        assertThat(cambioPostEnvio.getResponse().getStatus()).isEqualTo(409);

        MvcResult confirmacion = mvc.perform(get(BASE + "/" + id + "/confirmacion").with(user(titular)))
                .andReturn();
        assertThat(confirmacion.getResponse().getStatus()).isEqualTo(200);
        assertThat(JsonPath.<Boolean>read(body(confirmacion), "$.verificacion.coincide")).isTrue();
        assertThat(JsonPath.<String>read(body(confirmacion), "$.verificacion.algoritmo")).isEqualTo("SHA-256");
    }

    @Test
    void enviarIncompletoDevuelveErroresPorCampo() throws Exception {
        String titular = "aspirante-incompleto";
        String id = idDe(crear(titular));

        MvcResult r = enviar(titular, id, 0);
        assertThat(r.getResponse().getStatus()).isEqualTo(422);
        assertThat(JsonPath.<String>read(body(r), "$.errores.apellido")).isNotBlank();
        assertThat(JsonPath.<String>read(body(r), "$.errores.acepta_datos")).isNotBlank();
    }

    @Test
    void otroAspiranteNoPuedeLeerNiModificarElBorrador() throws Exception {
        String dueno = "aspirante-dueno";
        String ajeno = "aspirante-ajeno";
        String id = idDe(crear(dueno));

        assertThat(mvc.perform(get(BASE + "/" + id).with(user(ajeno))).andReturn().getResponse().getStatus())
                .isEqualTo(404);
        assertThat(guardar(ajeno, id, "contacto", 0, Map.of("localidad", "X")).getResponse().getStatus())
                .isEqualTo(404);
        assertThat(enviar(ajeno, id, 0).getResponse().getStatus()).isEqualTo(404);
        assertThat(mvc.perform(get(BASE + "/" + id + "/confirmacion").with(user(ajeno))).andReturn()
                .getResponse().getStatus()).isEqualTo(404);
    }

    @Test
    void sinSesionNoHayAcceso() throws Exception {
        MvcResult r = mvc.perform(get(BASE)).andReturn();
        assertThat(r.getResponse().getStatus()).isIn(302, 401, 403);
        assertThat(r.getResponse().getContentAsString()).doesNotContain(PERIODO);
    }

    /** Completa los cinco pasos con datos sintéticos y devuelve la última versión. */
    private long completarBorrador(String titular, String id) throws Exception {
        Map<String, Map<String, Object>> pasos = new LinkedHashMap<>();
        pasos.put("datos_personales", Map.of(
                "apellido", "Pérez Sintético", "nombre", "Lucía", "tipo_documento", "DNI",
                "numero_documento", "30111222", "fecha_nacimiento", "1990-05-14"));
        pasos.put("contacto", Map.of(
                "email", "aspirante.sintetico@example.test", "telefono", "+54 11 5555-0101",
                "domicilio_calle", "Calle Ficticia", "domicilio_numero", "123",
                "localidad", "Ciudad Demo", "codigo_postal", "C1043AAB"));
        pasos.put("formacion", Map.of(
                "turno", "TARDE", "titulo_secundario", true,
                "institucion_secundaria", "Escuela Sintética N.º 1", "anio_egreso_secundario", "2008"));
        pasos.put("documentacion", Map.of(
                "acepta_datos", true, "acepta_veracidad", true, "observaciones", ""));
        pasos.put("revision", Map.of());

        long version = 0;
        for (Map.Entry<String, Map<String, Object>> paso : pasos.entrySet()) {
            MvcResult r = guardar(titular, id, paso.getKey(), version, paso.getValue());
            assertThat(r.getResponse().getStatus()).isEqualTo(200);
            version = versionDe(r);
        }
        return version;
    }

    private MvcResult crear(String titular) throws Exception {
        return mvc.perform(post(BASE).with(user(titular)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("periodo", PERIODO, "programa", PROGRAMA))))
                .andReturn();
    }

    private MvcResult guardar(String titular, String id, String paso, long version, Map<String, Object> campos)
            throws Exception {
        MockHttpServletRequestBuilder peticion = put(BASE + "/" + id + "/pasos/" + paso)
                .with(user(titular)).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("version", version, "campos", campos)));
        return mvc.perform(peticion).andReturn();
    }

    private MvcResult enviar(String titular, String id, long version) throws Exception {
        return mvc.perform(post(BASE + "/" + id + "/enviar").with(user(titular)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("version", version))))
                .andReturn();
    }

    private static String body(MvcResult r) throws Exception {
        return r.getResponse().getContentAsString();
    }

    private static String idDe(MvcResult r) throws Exception {
        return JsonPath.read(body(r), "$.id");
    }

    private static long versionDe(MvcResult r) throws Exception {
        return ((Number) JsonPath.read(body(r), "$.version")).longValue();
    }
}
