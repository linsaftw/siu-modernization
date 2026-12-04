package ar.linsaftw.demo.interop.adaptadores;

/** Parametros de una lectura a una fuente. La semilla hace reproducible la generacion sintetica. */
public record ConsultaOrigen(String institucion, int periodo, int cantidad, long semilla) {

	public ConsultaOrigen {
		if (institucion == null || !institucion.matches("[0-9]{4,8}")) {
			throw new IllegalArgumentException("institucion debe tener entre 4 y 8 digitos");
		}
		if (periodo < 2000 || periodo > 2100) {
			throw new IllegalArgumentException("periodo fuera de rango 2000..2100");
		}
		if (cantidad < 1 || cantidad > 5000) {
			throw new IllegalArgumentException("cantidad fuera de rango 1..5000");
		}
	}
}
