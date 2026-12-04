package ar.linsaftw.demo.pagos;

import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;

import tools.jackson.databind.ObjectMapper;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(PagosProperties.class)
class PagosConfig {

	static final String FIXTURE_CLASSPATH = "fixtures/pagos/sandbox-pasarela-2027.json";

	@Bean
	@ConditionalOnMissingBean(Clock.class)
	Clock clock() {
		return Clock.systemUTC();
	}

	@Bean
	PagosFixture pagosFixture(ObjectMapper mapper) throws IOException {
		try (InputStream in = new ClassPathResource(FIXTURE_CLASSPATH).getInputStream()) {
			return mapper.readValue(in, PagosFixture.class);
		}
	}
}
