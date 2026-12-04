package ar.linsaftw.demo.preinscripcion;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class PreinscripcionConfiguracion {

    /** Reloj del calendario argentino para fechas de nacimiento, edades y año de confirmación. */
    @Bean
    Clock relojPreinscripcion() {
        return Clock.system(ZoneId.of("America/Argentina/Buenos_Aires"));
    }
}
