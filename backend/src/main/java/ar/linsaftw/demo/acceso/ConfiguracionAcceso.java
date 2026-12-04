package ar.linsaftw.demo.acceso;

import jakarta.servlet.ServletContext;
import jakarta.servlet.SessionCookieConfig;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.servlet.ServletContextInitializer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.core.session.SessionRegistryImpl;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.session.HttpSessionEventPublisher;

/**
 * Seguridad del modulo: cadena propia para /api/demo/v1/acceso/** con denegacion por defecto,
 * cookie de sesion HttpOnly, SameSite=Strict y Secure, y CSRF por token de sesion.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(AccesoProperties.class)
class ConfiguracionAcceso {

    static final String BASE = "/api/demo/v1/acceso";
    static final String INSCRIPCION = "/api/demo/v1/inscripcion";

    @Bean
    SessionRegistry accesoSessionRegistry() {
        return new SessionRegistryImpl();
    }

    /** Necesario para que el registro de sesiones elimine las sesiones destruidas por el contenedor. */
    @Bean
    HttpSessionEventPublisher accesoHttpSessionEventPublisher() {
        return new HttpSessionEventPublisher();
    }

    /** Cookie JSESSIONID con HttpOnly, Secure (configurable) y SameSite=Strict, aplicada al arrancar el contexto. */
    @Bean
    ServletContextInitializer accesoCookieDeSesion(AccesoProperties props) {
        return new CookieDeSesionAcceso(props.cookieSegura());
    }

    static final class CookieDeSesionAcceso implements ServletContextInitializer, Ordered {

        private final boolean segura;

        CookieDeSesionAcceso(boolean segura) {
            this.segura = segura;
        }

        @Override
        public void onStartup(ServletContext servletContext) {
            SessionCookieConfig cookie = servletContext.getSessionCookieConfig();
            cookie.setHttpOnly(true);
            cookie.setSecure(segura);
            cookie.setAttribute("SameSite", "Strict");
        }

        /** Ultimo en ejecutarse, para que prevalezca sobre la configuracion automatica de Boot. */
        @Override
        public int getOrder() {
            return Ordered.LOWEST_PRECEDENCE;
        }
    }

    @Bean
    @Order(1)
    SecurityFilterChain accesoSecurityFilterChain(HttpSecurity http, SessionRegistry registro) throws Exception {
        http.securityMatcher(BASE + "/**", INSCRIPCION + "/**")
                .authorizeHttpRequests(a -> a
                        .requestMatchers(HttpMethod.GET, BASE + "/csrf").permitAll()
                        .requestMatchers(HttpMethod.POST, BASE + "/sesiones", BASE + "/recuperaciones",
                                BASE + "/recuperaciones/confirmaciones").permitAll()
                        .requestMatchers(BASE + "/sesion", BASE + "/sesiones").authenticated()
                        .requestMatchers(BASE + "/usuarios", BASE + "/usuarios/**").hasRole("ADMIN")
                        .requestMatchers(BASE + "/analisis/**").hasAnyRole("ANALISTA", "ADMIN")
                        // Inscripcion: sin sesion 401 (no redirect); rol no alumno lo resuelve el controlador con 403.
                        .requestMatchers(INSCRIPCION + "/**").authenticated()
                        .anyRequest().denyAll())
                .csrf(Customizer.withDefaults())
                // ConcurrentSessionFilter: sin esto expireNow() del registro nunca se aplica (reset cierra sesiones previas).
                .sessionManagement(s -> s.maximumSessions(-1).sessionRegistry(registro)
                        .expiredSessionStrategy(e -> e.getResponse().setStatus(HttpStatus.UNAUTHORIZED.value())))
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .exceptionHandling(e -> e
                        .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED))
                        .accessDeniedHandler(accesoAccessDeniedHandler()));
        return http.build();
    }

    /**
     * 403 sin sendError: un sendError dispara un dispatch ERROR a /error, que la cadena general (autenticada)
     * rechaza con 401 y oculta el 403 real (CSRF invalido, rol insuficiente).
     */
    static AccessDeniedHandler accesoAccessDeniedHandler() {
        return (request, response, denegacion) -> response.setStatus(HttpStatus.FORBIDDEN.value());
    }

    /** Resto de la aplicacion: mismo comportamiento que el valor por defecto de Spring Boot. */
    @Bean
    @Order(Ordered.LOWEST_PRECEDENCE)
    SecurityFilterChain restoSecurityFilterChain(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(a -> a
                        .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                        .anyRequest().authenticated())
                .formLogin(Customizer.withDefaults())
                .httpBasic(Customizer.withDefaults());
        return http.build();
    }
}
