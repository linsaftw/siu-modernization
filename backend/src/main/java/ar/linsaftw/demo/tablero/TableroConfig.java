package ar.linsaftw.demo.tablero;

import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(TableroProperties.class)
class TableroConfig {

	@Bean
	@ConditionalOnProperty(prefix = "demo.tablero", name = "seed", havingValue = "true", matchIfMissing = true)
	ApplicationRunner tableroSeedRunner(TableroDemoSeeder seeder) {
		return args -> seeder.sembrar();
	}
}
