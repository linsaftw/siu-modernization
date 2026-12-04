package ar.linsaftw.demo.pagos;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import ar.linsaftw.demo.pagos.aplicacion.PagosService;

/** Siembra idempotente de las ordenes demo del fixture. Solo corre con demo.pagos.seed-enabled=true. */
@Component
class PagosSeedRunner implements ApplicationRunner {

	private final PagosProperties properties;
	private final PagosService servicio;

	PagosSeedRunner(PagosProperties properties, PagosService servicio) {
		this.properties = properties;
		this.servicio = servicio;
	}

	@Override
	public void run(ApplicationArguments args) {
		if (Boolean.TRUE.equals(properties.seedEnabled())) {
			servicio.sembrarDemo();
		}
	}
}
