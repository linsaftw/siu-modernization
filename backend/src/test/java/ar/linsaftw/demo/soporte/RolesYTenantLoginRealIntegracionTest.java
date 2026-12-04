package ar.linsaftw.demo.soporte;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Autorizacion por rol y tenant con LOGIN REAL (POST /acceso/sesiones sobre HTTP) contra PostgreSQL 17 real.
 * Cada usuario sintetico del seed de acceso inicia sesion y consume los endpoints con su propia cookie.
 * Rol cruzado: 403. Institucion ajena: sin datos de la otra institucion.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "catalogo.seed.enabled=true",
        "demo.pagos.seed-enabled=true",
        "demo.tablero.seed=true",
        "demo.acceso.login-por-ip=100000",
        "demo.acceso.login-por-usuario=100000"})
class RolesYTenantLoginRealIntegracionTest {

    private static final String CLAVE = "Clave-Sintetica-2027!";
    private static final String CATALOGO_DOCENTE = "/api/demo/v1/catalogo/docentes/me/comisiones";
    private static final String NOTAS_ACTA = "/api/demo/v1/notas/comisiones/%s/acta";
    private static final String PAGOS_OPERACIONES = "/api/demo/v1/pagos/sandbox/operaciones";
    private static final String PAGOS_ASIENTOS = "/api/demo/v1/pagos/sandbox/asientos";
    private static final String TABLERO_AGREGADOS = "/api/demo/v1/tablero/agregados?institucion=%s&periodo=%s";
    private static final int K_MINIMO = 5;

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        PostgresPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    @Autowired
    JdbcClient jdbc;

    private ClienteAccesoPrueba cliente() {
        return new ClienteAccesoPrueba(puerto);
    }

    private String sesionDe(ClienteAccesoPrueba c, String usuario) {
        return c.loginCookie(usuario, CLAVE);
    }

    private String codigoInstitucionDe(String usuario) {
        return jdbc.sql("SELECT i.codigo FROM acc_usuario u JOIN acc_institucion i ON i.id = u.institucion_id "
                + "WHERE u.usuario = :u").param("u", usuario).query(String.class).single();
    }

    // ---- catalogo: docentes/me/comisiones ----------------------------------------------------------

    @Test
    void catalogoDocenteVeSoloSusComisionesConLoginReal() {
        ClienteAccesoPrueba c = cliente();
        String cookie = sesionDe(c, "docente.a");
        long propias = jdbc.sql("SELECT COUNT(*) FROM catalogo_comision WHERE docente_usuario = 'docente.a'")
                .query(Long.class).single();
        assertThat(propias).isPositive();

        Respuesta r = c.leer(CATALOGO_DOCENTE, cookie);
        assertEquals(200, r.estado(), r.cuerpo());
        assertEquals(propias, JSON.readTree(r.cuerpo()).path("comisiones").size());
    }

    @Test
    void catalogoRolCruzadoRecibeProhibido() {
        ClienteAccesoPrueba c = cliente();
        for (String usuario : List.of("alumno.a", "admin.a", "analista.a")) {
            Respuesta r = c.leer(CATALOGO_DOCENTE, sesionDe(c, usuario));
            assertEquals(403, r.estado(), usuario + " no debe ver comisiones docentes: " + r.cuerpo());
        }
    }

    // ---- notas: acta por comision -------------------------------------------------------------------

    @Test
    void notasDocenteSinAsignacionRecibeProhibidoSinDatos() {
        ClienteAccesoPrueba c = cliente();
        String otraComision = jdbc.sql("SELECT id::text FROM catalogo_comision "
                + "WHERE docente_usuario IS DISTINCT FROM 'docente.a' ORDER BY id LIMIT 1")
                .query(String.class).single();
        Respuesta r = c.leer(NOTAS_ACTA.formatted(otraComision), sesionDe(c, "docente.a"));
        assertEquals(403, r.estado(), r.cuerpo());
        assertThat(r.cuerpo()).contains("COMISION_NO_ASIGNADA");
    }

    @Test
    void notasRolAlumnoRecibeProhibido() {
        ClienteAccesoPrueba c = cliente();
        String comision = jdbc.sql("SELECT id::text FROM catalogo_comision WHERE docente_usuario = 'docente.a' "
                + "ORDER BY id LIMIT 1").query(String.class).single();
        Respuesta r = c.leer(NOTAS_ACTA.formatted(comision), sesionDe(c, "alumno.a"));
        assertEquals(403, r.estado(), r.cuerpo());
    }

    // ---- pagos sandbox: operaciones y asientos ------------------------------------------------------

    @Test
    void pagosAdminYAnalistaVenSoloSuInstitucion() {
        ClienteAccesoPrueba c = cliente();
        for (String usuario : List.of("admin.a", "analista.a")) {
            String codigo = codigoInstitucionDe(usuario);
            Set<String> esperadas = new HashSet<>(jdbc.sql(
                    "SELECT referencia FROM pago_orden WHERE institucion_codigo = :c")
                    .param("c", codigo).query(String.class).list());

            Respuesta r = c.leer(PAGOS_OPERACIONES, sesionDe(c, usuario));
            assertEquals(200, r.estado(), usuario + ": " + r.cuerpo());
            Set<String> recibidas = new HashSet<>();
            for (JsonNode op : JSON.readTree(r.cuerpo()).path("operaciones")) {
                recibidas.add(op.path("referencia").asString());
            }
            assertEquals(esperadas, recibidas, usuario + " debe ver solo operaciones de " + codigo);

            Respuesta asientos = c.leer(PAGOS_ASIENTOS, sesionDe(c, usuario));
            assertEquals(200, asientos.estado(), asientos.cuerpo());
        }
    }

    @Test
    void pagosAdminDeOtraInstitucionNoVeOperacionesAjenas() {
        ClienteAccesoPrueba c = cliente();
        String codigoA = codigoInstitucionDe("admin.a");
        String codigoB = codigoInstitucionDe("admin.b");
        assertThat(codigoA).isNotEqualTo(codigoB);
        Set<String> refsDeA = new HashSet<>(jdbc.sql("SELECT referencia FROM pago_orden WHERE institucion_codigo = :c")
                .param("c", codigoA).query(String.class).list());

        Respuesta r = c.leer(PAGOS_OPERACIONES, sesionDe(c, "admin.b"));
        assertEquals(200, r.estado(), r.cuerpo());
        for (JsonNode op : JSON.readTree(r.cuerpo()).path("operaciones")) {
            assertThat(refsDeA).doesNotContain(op.path("referencia").asString());
        }
    }

    @Test
    void pagosRolCruzadoRecibeProhibido() {
        ClienteAccesoPrueba c = cliente();
        for (String usuario : List.of("docente.a", "alumno.a", "alumno.b")) {
            String cookie = sesionDe(c, usuario);
            assertEquals(403, c.leer(PAGOS_OPERACIONES, cookie).estado(), usuario + " operaciones");
            assertEquals(403, c.leer(PAGOS_ASIENTOS, cookie).estado(), usuario + " asientos");
        }
    }

    // ---- tablero: agregados con k-anonimato ---------------------------------------------------------

    @Test
    void tableroAgregadosSuprimeGruposBajoK() {
        ClienteAccesoPrueba c = cliente();
        String institucion = codigoInstitucionDe("analista.a");
        sembrarRetencion(institucion, 40);
        String periodo = "2027-1";

        Respuesta r = c.leer(TABLERO_AGREGADOS.formatted(institucion, periodo), sesionDe(c, "analista.a"));
        assertEquals(200, r.estado(), r.cuerpo());
        JsonNode filas = JSON.readTree(r.cuerpo()).path("filas");
        assertThat(filas.size()).isPositive();
        for (JsonNode fila : filas) {
            if (fila.path("suprimido").asBoolean()) {
                assertThat(fila.path("poblacion").isNull() || fila.path("poblacion").isMissingNode())
                        .as("grupo suprimido sin poblacion: %s", fila).isTrue();
                assertThat(fila.path("retenidos").isNull() || fila.path("retenidos").isMissingNode())
                        .as("grupo suprimido sin retenidos: %s", fila).isTrue();
            } else {
                assertThat(fila.path("poblacion").asInt()).as("grupo publicado con poblacion >= k").isGreaterThanOrEqualTo(K_MINIMO);
            }
        }
    }

    @Test
    void tableroRolCruzadoRecibeProhibido() {
        ClienteAccesoPrueba c = cliente();
        String cookieDocente = sesionDe(c, "docente.a");
        String cookieAlumno = sesionDe(c, "alumno.a");
        assertEquals(403, c.leer(TABLERO_AGREGADOS.formatted("INST-DEMO-01", "2027-1"), cookieDocente).estado());
        assertEquals(403, c.leer(TABLERO_AGREGADOS.formatted("INST-DEMO-01", "2027-1"), cookieAlumno).estado());
    }

    /** Datos sinteticos propios de la institucion: TST-A publicable (poblacion dada), TST-B suprimido (3). */
    private void sembrarRetencion(String institucion, int poblacion) {
        jdbc.sql("DELETE FROM tab_retencion WHERE institucion = :i").param("i", institucion).update();
        jdbc.sql("INSERT INTO tab_retencion (institucion, carrera, cohorte, periodo, ingresantes, retenidos) VALUES "
                + "(:i, 'TST-A', '2025-1', '2027-1', :p, 30), (:i, 'TST-B', '2025-1', '2027-1', 3, 1)")
                .param("i", institucion).param("p", poblacion).update();
    }

    @Test
    void tableroAgregadosNoCruzaTenantsConLoginReal() {
        ClienteAccesoPrueba c = cliente();
        String propia = codigoInstitucionDe("analista.a");
        String ajena = codigoInstitucionDe("admin.b");
        sembrarRetencion(propia, 40);
        sembrarRetencion(ajena, 777);
        String cookieAnalista = sesionDe(c, "analista.a");
        String cookieAdmin = sesionDe(c, "admin.b");

        Respuesta sinParametro = c.leer("/api/demo/v1/tablero/agregados?periodo=2027-1", cookieAnalista);
        assertEquals(200, sinParametro.estado(), sinParametro.cuerpo());
        assertThat(sinParametro.cuerpo()).contains("\"poblacion\":40").doesNotContain("777");

        Respuesta ajenaParaAnalista = c.leer(TABLERO_AGREGADOS.formatted(ajena, "2027-1"), cookieAnalista);
        assertEquals(403, ajenaParaAnalista.estado(), ajenaParaAnalista.cuerpo());
        assertThat(ajenaParaAnalista.cuerpo()).doesNotContain("777").doesNotContain("\"filas\"");

        Respuesta propiaParaAdmin = c.leer(TABLERO_AGREGADOS.formatted(propia, "2027-1"), cookieAdmin);
        assertEquals(403, propiaParaAdmin.estado(), propiaParaAdmin.cuerpo());
        assertThat(propiaParaAdmin.cuerpo()).doesNotContain("\"poblacion\":40");

        Respuesta adminPropio = c.leer("/api/demo/v1/tablero/agregados?periodo=2027-1", cookieAdmin);
        assertEquals(200, adminPropio.estado(), adminPropio.cuerpo());
        assertThat(adminPropio.cuerpo()).contains("\"poblacion\":777").doesNotContain("\"poblacion\":40");
    }

    @Test
    void sinSesionNoHayDatos() {
        ClienteAccesoPrueba c = cliente();
        assertEquals(401, c.leer(PAGOS_OPERACIONES, null).estado());
        assertEquals(401, c.leer(CATALOGO_DOCENTE, null).estado());
    }
}
