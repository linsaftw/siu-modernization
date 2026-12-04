package ar.linsaftw.demo.soporte;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/** PostgreSQL 17 real (Testcontainers) compartido por las pruebas de integracion. Sin H2. */
public final class PostgresPrueba {

    private static final PostgreSQLContainer POSTGRES =
            new PostgreSQLContainer(DockerImageName.parse("postgres:17"))
                    .withCommand("postgres", "-c", "max_connections=400");

    static {
        POSTGRES.start();
    }

    private PostgresPrueba() {
    }

    public static void registrar(DynamicPropertyRegistry registro) {
        registro.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registro.add("spring.datasource.username", POSTGRES::getUsername);
        registro.add("spring.datasource.password", POSTGRES::getPassword);
    }
}
