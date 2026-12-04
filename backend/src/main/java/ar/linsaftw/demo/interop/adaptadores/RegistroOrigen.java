package ar.linsaftw.demo.interop.adaptadores;

import ar.linsaftw.demo.interop.dominio.FuenteOrigen;
import ar.linsaftw.demo.interop.dominio.TipoRegistro;
import java.util.Collections;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;

/** Registro tal como llega de una fuente, antes de validar. Campos como texto para no perder el formato original. */
public record RegistroOrigen(FuenteOrigen fuente, TipoRegistro tipo, int linea, Map<String, String> campos) {

	public RegistroOrigen {
		Objects.requireNonNull(fuente, "fuente");
		Objects.requireNonNull(tipo, "tipo");
		Objects.requireNonNull(campos, "campos");
		if (linea <= 0) {
			throw new IllegalArgumentException("linea debe ser mayor que cero");
		}
		campos = Collections.unmodifiableMap(new TreeMap<>(campos));
	}
}
