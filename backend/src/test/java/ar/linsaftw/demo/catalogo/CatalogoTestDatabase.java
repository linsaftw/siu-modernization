package ar.linsaftw.demo.catalogo;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/** PostgreSQL 17 real (sin H2) para las pruebas del modulo catalogo. */
@TestConfiguration(proxyBeanMethods = false)
public class CatalogoTestDatabase {

	@Bean
	@ServiceConnection
	PostgreSQLContainer catalogoPostgres() {
		return new PostgreSQLContainer(DockerImageName.parse("postgres:17"));
	}
}
