package ar.linsaftw.demo.acceso;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Parametros del modulo de acceso. Los limites son ventanas fijas por clave (IP o usuario normalizado).
 * La URL publica sale de configuracion: nunca se deriva del encabezado Host de la peticion.
 */
@ConfigurationProperties(prefix = "demo.acceso")
public record AccesoProperties(
        @DefaultValue("http://localhost:8765") String urlBasePublica,
        @DefaultValue("PT15M") Duration tokenVigencia,
        @DefaultValue("true") boolean cookieSegura,
        @DefaultValue("30") int loginPorIp,
        @DefaultValue("20") int loginPorUsuario,
        @DefaultValue("PT15M") Duration ventanaLogin,
        @DefaultValue("30") int confirmacionPorIp,
        @DefaultValue("20") int recuperacionPorIp,
        @DefaultValue("3") int recuperacionPorUsuario,
        @DefaultValue("PT1H") Duration ventanaRecuperacion) {
}
