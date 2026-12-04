package ar.linsaftw.demo.preinscripcion;

import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/** PostgreSQL real del módulo: versión fijada por SPEC (17), sin H2. */
@TestConfiguration(proxyBeanMethods = false)
public class PreinscripcionPostgresConfiguracion {

    @Bean
    @ServiceConnection
    PostgreSQLContainer postgresPreinscripcion() {
        return new PostgreSQLContainer(DockerImageName.parse("postgres:17"));
    }
}
