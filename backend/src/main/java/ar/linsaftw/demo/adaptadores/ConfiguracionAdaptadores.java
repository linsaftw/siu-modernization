package ar.linsaftw.demo.adaptadores;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Cadena propia del namespace compat Guarani (ADR 0013 y 0014). Acotada a {@code /guarani/rest/**}:
 * sin catch-all, sin sesion ni cookies, sin CSRF (no hay estado que proteger). Las decisiones de acceso
 * estan en docs/adr/0014-adaptadores-guarani-stateless.md.
 */
@Configuration(proxyBeanMethods = false)
class ConfiguracionAdaptadores {

    static final String NAMESPACE = "/guarani/rest/**";

    /** Unicas rutas publicas del namespace (ADR 0015): status e info de v1 y v2, para cualquier metodo. */
    static final String[] PUBLICAS = {
        "/guarani/rest/v1/status", "/guarani/rest/v1/info",
        "/guarani/rest/v2/status", "/guarani/rest/v2/info"
    };

    @Bean
    @Order(Ordered.LOWEST_PRECEDENCE - 1)
    SecurityFilterChain guaraniSecurityFilterChain(HttpSecurity http,
            @Value("${demo.guarani.compat.usuario:guarani-compat-sintetico}") String usuario,
            @Value("${demo.guarani.compat.clave:compat-sintetica-2027}") String clave) throws Exception {
        // Usuario de servicio sintetico, acotado a esta cadena (no es un bean global de UserDetailsService).
        PasswordEncoder codificador = PasswordEncoderFactories.createDelegatingPasswordEncoder();
        InMemoryUserDetailsManager usuarios = new InMemoryUserDetailsManager(
                User.withUsername(usuario).password(codificador.encode(clave)).roles("COMPAT").build());
        DaoAuthenticationProvider proveedor = new DaoAuthenticationProvider(usuarios);
        proveedor.setPasswordEncoder(codificador);

        http.securityMatcher(NAMESPACE)
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authenticationProvider(proveedor)
                .httpBasic(b -> b.realmName("Guarani compat sintetico"))
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                // 401 con WWW-Authenticate para todo lo demas: lectura y escritura exigen Basic (ADR 0015).
                .authorizeHttpRequests(a -> a.requestMatchers(PUBLICAS).permitAll().anyRequest().authenticated());
        return http.build();
    }
}
