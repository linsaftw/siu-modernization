package ar.linsaftw.demo.acceso;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.soporte.ClienteAccesoPrueba;
import ar.linsaftw.demo.soporte.ClienteAccesoPrueba.Respuesta;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** Limites de tasa por usuario (login y recuperacion) con umbrales bajos y verificacion de no enumeracion. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "demo.acceso.login-por-ip=100000",
        "demo.acceso.recuperacion-por-ip=100000",
        "demo.acceso.login-por-usuario=3",
        "demo.acceso.recuperacion-por-usuario=2"})
class AccesoLimiteTasaTest {

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        PostgresAccesoPrueba.registrar(registro);
    }

    @LocalServerPort
    int puerto;

    @Autowired
    LimitadorTasa limitador;

    @Autowired
    RepositorioAcceso repositorio;

    @Autowired
    ClaveHasher hasher;

    private String crearUsuario() {
        String usuario = "limite." + UUID.randomUUID().toString().substring(0, 8);
        long institucion = repositorio.institucionIdPorCodigo("INST-SINT-A").orElseThrow();
        repositorio.insertarUsuario(institucion, usuario, usuario + "@demo.example", "Limite sintetico", Rol.ALUMNO,
                hasher.hashear("Clave-Sintetica-2027!"));
        return usuario;
    }

    @Test
    void limitadorCuentaVentanaFijaYRechazaTrasElMaximo() {
        String clave = "prueba." + UUID.randomUUID();
        assertTrue(limitador.permitir("prueba", clave, 2, Duration.ofMinutes(5)));
        assertTrue(limitador.permitir("prueba", clave, 2, Duration.ofMinutes(5)));
        assertFalse(limitador.permitir("prueba", clave, 2, Duration.ofMinutes(5)));
    }

    @Test
    void loginPorUsuarioSeBloqueaConRetryAfterSinRevelarExistencia() {
        ClienteAccesoPrueba c = new ClienteAccesoPrueba(puerto);
        String existente = crearUsuario();
        String inexistente = "fantasma." + UUID.randomUUID().toString().substring(0, 8);

        for (int i = 0; i < 3; i++) {
            assertEquals(401, c.login(existente, "Clave-Incorrecta-2027").estado());
            assertEquals(401, c.login(inexistente, "Clave-Incorrecta-2027").estado());
        }
        Respuesta bloqueadoExistente = c.login(existente, "Clave-Sintetica-2027!");
        Respuesta bloqueadoInexistente = c.login(inexistente, "Clave-Incorrecta-2027");

        assertEquals(429, bloqueadoExistente.estado(), "La clave correcta tambien queda limitada");
        assertEquals(429, bloqueadoInexistente.estado());
        assertNotNull(bloqueadoExistente.retryAfter());
        assertEquals(bloqueadoExistente.cuerpo(), bloqueadoInexistente.cuerpo());
    }

    @Test
    void recuperacionPorUsuarioSeLimitaDespuesDelMaximo() {
        ClienteAccesoPrueba c = new ClienteAccesoPrueba(puerto);
        String usuario = crearUsuario();
        for (int i = 0; i < 2; i++) {
            Respuesta r = c.enviarAnonimo("POST", "/api/demo/v1/acceso/recuperaciones",
                    "{\"usuario\":\"%s\"}".formatted(usuario));
            assertEquals(202, r.estado());
        }
        Respuesta tercera = c.enviarAnonimo("POST", "/api/demo/v1/acceso/recuperaciones",
                "{\"usuario\":\"%s\"}".formatted(usuario));
        assertEquals(429, tercera.estado());
        assertNotNull(tercera.retryAfter());
    }
}
