package ar.linsaftw.demo.pagos;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Cadenas de seguridad del modulo pagos.
 *
 * <p>Webhook: sin sesion ni CSRF, la autenticidad la da la firma HMAC del sandbox (S-04).
 * Resto de la API: mismo comportamiento que el default de Spring Boot (autenticado, httpBasic y formLogin).
 * Pendiente para el modulo acceso: reemplazar la cadena de API por la configuracion global (ver docs/swarm/pagos-requests.md).
 */
@Configuration(proxyBeanMethods = false)
class PagosSecurityConfig {

	@Bean
	@Order(Ordered.HIGHEST_PRECEDENCE)
	SecurityFilterChain pagosWebhookSandboxChain(HttpSecurity http) throws Exception {
		http.securityMatcher("/api/demo/v1/pagos/webhooks/**")
				.csrf(csrf -> csrf.disable())
				.authorizeHttpRequests(auth -> auth.anyRequest().permitAll());
		return http.build();
	}

	@Bean
	@Order(Ordered.LOWEST_PRECEDENCE - 1)
	SecurityFilterChain pagosApiFallbackChain(HttpSecurity http) throws Exception {
		http.authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
				.httpBasic(Customizer.withDefaults())
				.formLogin(Customizer.withDefaults());
		return http.build();
	}
}
