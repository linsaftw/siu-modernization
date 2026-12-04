package ar.linsaftw.demo.comun;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Unico Clock de la aplicacion (calendario argentino). Los modulos solo usan instantes o este huso. */
@Configuration(proxyBeanMethods = false)
class RelojConfig {

    @Bean
    Clock clock() {
        return Clock.system(ZoneId.of("America/Argentina/Buenos_Aires"));
    }
}
