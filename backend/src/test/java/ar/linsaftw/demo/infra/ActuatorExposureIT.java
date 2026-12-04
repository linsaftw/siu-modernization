package ar.linsaftw.demo.infra;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Infra gate: actuator health probes and metrics are exposed as configured in docker-compose.yml
 * (MANAGEMENT_ENDPOINTS_WEB_EXPOSURE_INCLUDE), against a real PostgreSQL 17 container. No H2.
 * Authenticated access is used because the demo security chain protects /actuator by default.
 */
@SpringBootTest(properties = {
		"management.endpoints.web.exposure.include=health,info,metrics,prometheus",
		"management.endpoint.health.probes.enabled=true" })
@AutoConfigureMockMvc
@Testcontainers
class ActuatorExposureIT {

	@Container
	@ServiceConnection
	static PostgreSQLContainer postgres = new PostgreSQLContainer(
			DockerImageName.parse("postgres:17.12-alpine3.23@sha256:57a828ad76b719bbed499fc30f71754bbe37d78c8c4c990a1a2096380b8d7ca5"));

	@Autowired
	MockMvc mvc;

	@Test
	@WithMockUser
	void readinessAndLivenessProbesAreUp() throws Exception {
		mvc.perform(get("/actuator/health/readiness"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("UP"));
		mvc.perform(get("/actuator/health/liveness"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("UP"));
	}

	@Test
	@WithMockUser
	void metricsEndpointIsExposed() throws Exception {
		mvc.perform(get("/actuator/metrics")).andExpect(status().isOk());
		mvc.perform(get("/actuator/metrics/jvm.memory.used")).andExpect(status().isOk());
	}

}
