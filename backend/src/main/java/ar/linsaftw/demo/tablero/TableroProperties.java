package ar.linsaftw.demo.tablero;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Parametros del tablero. El umbral de supresion k nunca baja de 5: el valor configurable
 * solo puede subir para endurecer la privacidad.
 *
 * @param kAnonimato minimo de personas o cargos por grupo para publicar metricas
 * @param seed       si es true, siembra el fixture sintetico determinista al arrancar
 */
@ConfigurationProperties(prefix = "demo.tablero")
public record TableroProperties(Integer kAnonimato, boolean seed) {

	public static final int K_MINIMO_NORMATIVO = 5;

	public TableroProperties {
		if (kAnonimato == null) {
			kAnonimato = K_MINIMO_NORMATIVO;
		}
		if (kAnonimato < K_MINIMO_NORMATIVO) {
			throw new IllegalArgumentException(
					"demo.tablero.k-anonimato no puede ser menor que " + K_MINIMO_NORMATIVO + ": " + kAnonimato);
		}
	}

	public int k() {
		return kAnonimato;
	}
}
