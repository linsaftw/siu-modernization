package ar.linsaftw.demo.interop.adaptadores;

import ar.linsaftw.demo.interop.dominio.FuenteOrigen;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Registra solo adaptadores sinteticos. No hay conectores a sistemas institucionales reales:
 * hasta contar con autorizacion y contrato, esas fuentes quedan deshabilitadas por ausencia de bean.
 */
@Configuration(proxyBeanMethods = false)
class InteropAdaptadoresConfig {

	@Bean
	PuertoFuenteOrigen fuenteSinteticaGuarani() {
		return new FuenteSinteticaAdapter(FuenteOrigen.GUARANI);
	}

	@Bean
	PuertoFuenteOrigen fuenteSinteticaAraucano() {
		return new FuenteSinteticaAdapter(FuenteOrigen.ARAUCANO);
	}

	@Bean
	PuertoFuenteOrigen fuenteSinteticaMapuche() {
		return new FuenteSinteticaAdapter(FuenteOrigen.MAPUCHE);
	}

	@Bean
	PuertoFuenteOrigen fuenteSinteticaPilaga() {
		return new FuenteSinteticaAdapter(FuenteOrigen.PILAGA);
	}

	@Bean
	PuertoFuenteOrigen fuenteSinteticaKolla() {
		return new FuenteSinteticaAdapter(FuenteOrigen.KOLLA);
	}
}
