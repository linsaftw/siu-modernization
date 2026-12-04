package ar.linsaftw.demo.acceso;

import static ar.linsaftw.demo.acceso.Aserciones.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.acceso.ClienteAccesoPrueba.Respuesta;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Pruebas de G04 contra HTTP real y PostgreSQL 17 (Testcontainers). Cada caso que cambia credenciales
 * usa un usuario sintetico propio para no interferir con las cuentas semilla.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "demo.acceso.login-por-ip=100000",
        "demo.acceso.login-por-usuario=100000",
        "demo.acceso.confirmacion-por-ip=100000",
        "demo.acceso.recuperacion-por-ip=100000",
        "demo.acceso.recuperacion-por-usuario=100000"})
class AccesoIntegracionTest {

    static final String CLAVE_SEMILLA = "Clave-Sintetica-2027!";
    static final String CLAVE_NUEVA = "Nueva-Clave-Sintetica-2027";
    static final Pattern TOKEN_EN_CORREO = Pattern.compile("token=([A-Za-z0-9_-]{43})");
    static final String BASE = "/api/demo/v1/acceso";

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        PostgresAccesoPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    RepositorioAcceso repositorio;

    @Autowired
    ClaveHasher hasher;

    private ClienteAccesoPrueba cliente() {
        return new ClienteAccesoPrueba(puerto);
    }

    private String crearUsuario(String prefijo, Rol rol) {
        String usuario = prefijo + "." + UUID.randomUUID().toString().substring(0, 8);
        long institucion = repositorio.institucionIdPorCodigo("INST-SINT-A").orElseThrow();
        repositorio.insertarUsuario(institucion, usuario, usuario + "@demo.example", "Usuario sintetico", rol,
                hasher.hashear(CLAVE_SEMILLA));
        return usuario;
    }

    private long idUsuario(String usuario) {
        return jdbc.sql("SELECT id FROM acc_usuario WHERE usuario = :u").param("u", usuario).query(Long.class).single();
    }

    private String solicitarYLeerToken(ClienteAccesoPrueba c, String usuario) {
        Respuesta r = c.enviar("POST", BASE + "/recuperaciones", "{\"usuario\":\"%s\"}".formatted(usuario),
                null, c.csrf(null));
        assertEquals(202, r.estado());
        String cuerpo = jdbc.sql("SELECT cuerpo FROM acc_buzon_simulado WHERE usuario_id = :id ORDER BY id DESC LIMIT 1")
                .param("id", idUsuario(usuario))
                .query(String.class)
                .single();
        Matcher m = TOKEN_EN_CORREO.matcher(cuerpo);
        assertTrue(m.find(), "El correo simulado debe contener el enlace con token");
        return m.group(1);
    }

    private Respuesta confirmar(ClienteAccesoPrueba c, String token, String clave) {
        return c.mutar("POST", BASE + "/recuperaciones/confirmaciones",
                "{\"token\":\"%s\",\"clave\":\"%s\"}".formatted(token, clave), null);
    }

    @Test
    void loginEmiteCookieEndurecidaYRegeneraIdentificadorDeSesion() {
        ClienteAccesoPrueba c = cliente();
        ClienteAccesoPrueba.Sesion previa = c.csrf(null);

        Respuesta r = c.enviar("POST", BASE + "/sesiones",
                "{\"usuario\":\"alumno.a\",\"clave\":\"%s\"}".formatted(CLAVE_SEMILLA),
                previa.cookie(), previa);

        assertEquals(200, r.estado());
        assertThat(r.setCookie()).contains("HttpOnly").contains("Secure").contains("SameSite=Strict");
        String nueva = ClienteAccesoPrueba.cookieDe(r.setCookie());
        assertNotEquals(previa.cookie(), nueva, "El identificador de sesion debe cambiar tras el login");

        Respuesta yo = c.enviar("GET", BASE + "/sesion", null, nueva, null);
        assertEquals(200, yo.estado());
        assertThat(yo.cuerpo()).contains("\"rol\":\"ALUMNO\"");

        Respuesta anterior = c.enviar("GET", BASE + "/sesion", null, previa.cookie(), null);
        assertEquals(401, anterior.estado(), "El identificador previo al login no debe autenticar");
    }

    @Test
    void credencialesIncorrectasYUsuarioInexistenteDanRespuestaIdentica() {
        ClienteAccesoPrueba c = cliente();
        Respuesta claveMala = c.login("alumno.a", "Clave-Incorrecta-2027");
        Respuesta inexistente = c.login("no.existe.sintetico", "Clave-Incorrecta-2027");

        assertEquals(401, claveMala.estado());
        assertEquals(claveMala.estado(), inexistente.estado());
        assertEquals(claveMala.cuerpo(), inexistente.cuerpo());
        assertThat(claveMala.cuerpo()).contains("CREDENCIALES_INVALIDAS");
    }

    @Test
    void mutacionSinTokenCsrfEsRechazada() {
        ClienteAccesoPrueba c = cliente();
        ClienteAccesoPrueba.Sesion anonima = c.csrf(null);
        Respuesta r = c.enviar("POST", BASE + "/sesiones",
                "{\"usuario\":\"alumno.a\",\"clave\":\"%s\"}".formatted(CLAVE_SEMILLA),
                anonima.cookie(), null);
        assertEquals(403, r.estado());
    }

    @Test
    void campoDeRolEnElCuerpoNoSeAsignaDesdeElCliente() {
        ClienteAccesoPrueba c = cliente();
        ClienteAccesoPrueba.Sesion anonima = c.csrf(null);
        Respuesta r = c.enviar("POST", BASE + "/sesiones",
                "{\"usuario\":\"alumno.a\",\"clave\":\"%s\",\"rol\":\"ADMIN\"}".formatted(CLAVE_SEMILLA),
                anonima.cookie(), anonima);
        assertEquals(200, r.estado());
        assertThat(r.cuerpo()).contains("\"rol\":\"ALUMNO\"").doesNotContain("\"rol\":\"ADMIN\"");
    }

    @Test
    void autorizacionPorRolYTenancyEnServidor() {
        ClienteAccesoPrueba c = cliente();
        String cookieAdminA = c.loginCookie("admin.a", CLAVE_SEMILLA);

        Respuesta listado = c.enviar("GET", BASE + "/usuarios", null, cookieAdminA, null);
        assertEquals(200, listado.estado());
        assertThat(listado.cuerpo()).contains("alumno.a").contains("docente.a");
        assertThat(listado.cuerpo()).doesNotContain("alumno.b").doesNotContain("admin.b");

        long idAlumnoB = idUsuario("alumno.b");
        Respuesta ajeno = c.enviar("GET", BASE + "/usuarios/" + idAlumnoB, null, cookieAdminA, null);
        assertEquals(404, ajeno.estado(), "Recurso de otra institucion debe responder 404");

        String cookieAlumnoA = c.loginCookie("alumno.a", CLAVE_SEMILLA);
        assertEquals(403, c.enviar("GET", BASE + "/usuarios", null, cookieAlumnoA, null).estado());
        assertEquals(403, c.enviar("GET", BASE + "/analisis/resumen", null, cookieAlumnoA, null).estado());

        String cookieAnalista = c.loginCookie("analista.a", CLAVE_SEMILLA);
        Respuesta resumen = c.enviar("GET", BASE + "/analisis/resumen", null, cookieAnalista, null);
        assertEquals(200, resumen.estado());
        assertThat(resumen.cuerpo()).doesNotContain("alumno.a");
        assertEquals(403, c.enviar("GET", BASE + "/usuarios", null, cookieAnalista, null).estado());
    }

    @Test
    void rutaSinSesionDevuelve401() {
        ClienteAccesoPrueba c = cliente();
        assertEquals(401, c.enviar("GET", BASE + "/usuarios", null, null, null).estado());
        assertEquals(401, c.enviar("GET", BASE + "/sesion", null, null, null).estado());
    }

    @Test
    void recuperacionNoEnumeraYTokenEsDeUnSoloUso() {
        ClienteAccesoPrueba c = cliente();
        String usuario = crearUsuario("recupera", Rol.ALUMNO);

        Respuesta existente = c.enviar("POST", BASE + "/recuperaciones",
                "{\"usuario\":\"%s\"}".formatted(usuario), null, c.csrf(null));
        Respuesta inexistente = c.enviar("POST", BASE + "/recuperaciones",
                "{\"usuario\":\"fantasma.%s\"}".formatted(UUID.randomUUID()), null, c.csrf(null));
        assertEquals(202, existente.estado());
        assertEquals(existente.estado(), inexistente.estado());
        assertEquals(existente.cuerpo(), inexistente.cuerpo());

        String token = jdbc.sql("SELECT cuerpo FROM acc_buzon_simulado WHERE usuario_id = :id ORDER BY id DESC LIMIT 1")
                .param("id", idUsuario(usuario)).query(String.class).single();
        Matcher m = TOKEN_EN_CORREO.matcher(token);
        assertTrue(m.find());
        String tokenClaro = m.group(1);

        long guardadoEnClaro = jdbc.sql("SELECT count(*) FROM acc_token_recuperacion WHERE token_hash = :t")
                .param("t", tokenClaro).query(Long.class).single();
        assertEquals(0L, guardadoEnClaro, "El token en claro no debe persistirse");
        long guardadoHash = jdbc.sql("SELECT count(*) FROM acc_token_recuperacion WHERE token_hash = :h")
                .param("h", Criptografia.sha256Hex(tokenClaro)).query(Long.class).single();
        assertEquals(1L, guardadoHash);

        assertEquals(204, confirmar(c, tokenClaro, CLAVE_NUEVA).estado());
        Respuesta reuso = confirmar(c, tokenClaro, "Otra-Clave-Sintetica-2027");
        assertEquals(400, reuso.estado());
        assertThat(reuso.cuerpo()).contains("TOKEN_INVALIDO");

        assertEquals(401, c.login(usuario, CLAVE_SEMILLA).estado(), "La clave anterior ya no debe servir");
        assertEquals(200, c.login(usuario, CLAVE_NUEVA).estado());
    }

    @Test
    void tokenVencidoEsRechazado() {
        ClienteAccesoPrueba c = cliente();
        String usuario = crearUsuario("vencido", Rol.DOCENTE);
        String token = solicitarYLeerToken(c, usuario);

        jdbc.sql("""
                UPDATE acc_token_recuperacion
                SET creado_en = now() - interval '2 minutes', expira_en = now() - interval '1 minute'
                WHERE usuario_id = :id
                """).param("id", idUsuario(usuario)).update();

        Respuesta r = confirmar(c, token, CLAVE_NUEVA);
        assertEquals(400, r.estado());
        assertThat(r.cuerpo()).contains("TOKEN_INVALIDO");
        assertEquals(401, c.login(usuario, CLAVE_NUEVA).estado(), "Un token vencido no cambia la clave");
    }

    @Test
    void reseteoCierraSesionesPreviasDelUsuario() {
        ClienteAccesoPrueba c = cliente();
        String usuario = crearUsuario("sesion", Rol.ALUMNO);
        String cookieAbierta = c.loginCookie(usuario, CLAVE_SEMILLA);
        assertEquals(200, c.enviar("GET", BASE + "/sesion", null, cookieAbierta, null).estado());

        String token = solicitarYLeerToken(c, usuario);
        assertEquals(204, confirmar(c, token, CLAVE_NUEVA).estado());

        assertEquals(401, c.enviar("GET", BASE + "/sesion", null, cookieAbierta, null).estado(),
                "El reseteo debe cerrar sesiones abiertas");
    }

    @Test
    void logoutInvalidaLaSesionEnServidor() {
        ClienteAccesoPrueba c = cliente();
        String cookie = c.loginCookie("docente.a", CLAVE_SEMILLA);
        assertEquals(204, c.mutar("DELETE", BASE + "/sesiones", null, cookie).estado());
        assertEquals(401, c.enviar("GET", BASE + "/sesion", null, cookie, null).estado());
    }

    @Test
    void auditoriaEsDeSoloInsercion() {
        long institucion = repositorio.institucionIdPorCodigo("INST-SINT-A").orElseThrow();
        repositorio.auditar(institucion, null, "PRUEBA_INMUTABILIDAD", "OK");

        assertThrows(DataAccessException.class, () -> jdbc.sql(
                "UPDATE acc_auditoria SET resultado = 'ALTERADO' WHERE evento = 'PRUEBA_INMUTABILIDAD'").update());
        assertThrows(DataAccessException.class, () -> jdbc.sql(
                "DELETE FROM acc_auditoria WHERE evento = 'PRUEBA_INMUTABILIDAD'").update());
    }

    @Test
    void usuarioSinclaveDeDemoNoSePersisteEnClaro() {
        Map<String, Object> fila = jdbc.sql(
                "SELECT clave_hash FROM acc_usuario WHERE usuario = 'alumno.a'").query().singleRow();
        assertThat(String.valueOf(fila.get("clave_hash"))).startsWith("$2").doesNotContain(CLAVE_SEMILLA);
    }
}
