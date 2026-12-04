package ar.linsaftw.demo.adaptadores;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Cadena propia del namespace compat Guarani (ADR 0013 y 0014). Acotada a {@code /guarani/rest/**}:
 * sin catch-all, sin sesion ni cookies, sin CSRF (no hay estado que proteger). Las decisiones de acceso
 * estan en docs/adr/0014-adaptadores-guarani-stateless.md.
 */
@Configuration(proxyBeanMethods = false)
class ConfiguracionAdaptadores {

    static final String NAMESPACE = "/guarani/rest/**";

    @Bean
    @Order(Ordered.LOWEST_PRECEDENCE - 1)
    SecurityFilterChain guaraniSecurityFilterChain(HttpSecurity http) throws Exception {
        http.securityMatcher(NAMESPACE)
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                // Sin datos: el controlador solo responde 200 en status/info y 404/405/501 en el resto.
                // Al implementar un endpoint con datos, este permitAll debe pasar a authenticated (ADR 0014).
                .authorizeHttpRequests(a -> a.anyRequest().permitAll());
        return http.build();
    }
}
