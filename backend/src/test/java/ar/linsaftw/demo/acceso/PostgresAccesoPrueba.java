package ar.linsaftw.demo.acceso;

import org.springframework.test.context.DynamicPropertyRegistry;

/** Delegado al PostgreSQL 17 compartido de soporte (un solo contenedor por JVM). Sin H2. */
final class PostgresAccesoPrueba {

    private PostgresAccesoPrueba() {
    }

    static void registrar(DynamicPropertyRegistry registro) {
        ar.linsaftw.demo.soporte.PostgresPrueba.registrar(registro);
    }
}
