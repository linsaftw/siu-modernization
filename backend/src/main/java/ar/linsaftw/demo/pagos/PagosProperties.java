package ar.linsaftw.demo.pagos;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuracion del sandbox de pagos (E01).
 *
 * <p>{@code webhookSecret} vacio deshabilita el webhook (503): fail-closed. El valor real llega por
 * variable de entorno o secret store, nunca desde el repositorio.
 */
@ConfigurationProperties(prefix = "demo.pagos")
public record PagosProperties(String webhookSecret, Integer toleranciaSegundos, Boolean seedEnabled) {

	public PagosProperties {
		if (toleranciaSegundos == null) {
			toleranciaSegundos = 300;
		}
		if (seedEnabled == null) {
			seedEnabled = false;
		}
	}

	public boolean webhookHabilitado() {
		return webhookSecret != null && !webhookSecret.isBlank();
	}
}
