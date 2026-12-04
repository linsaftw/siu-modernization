package ar.linsaftw.demo.araucano;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;

/**
 * Fila de fuente sintetica de un periodo. 'tipo' significa calidad (archivo 0), tipo de actividad (2),
 * tipo de regularidad (3) o motivo de movilidad (13).
 */
record FuenteRegistro(
		int archivo,
		String alumnoId,
		int seq,
		String codigoTitulo,
		Integer anioIngreso,
		LocalDate fechaEgreso,
		String formaIngreso,
		String unidadAcademica,
		String dependenciaIngreso,
		String dependenciaEgreso,
		String tipo,
		LocalDate fecha,
		String codigoActividad,
		Integer anioCursada,
		String dependenciaCursada) {

	static final String COLUMNAS_SQL = "archivo, alumno_id, seq, codigo_titulo, anio_ingreso, fecha_egreso, "
			+ "forma_ingreso, unidad_academica, dependencia_ingreso, dependencia_egreso, tipo, fecha, "
			+ "codigo_actividad, anio_cursada, dependencia_cursada";

	static FuenteRegistro alumno(String id, int anioIngreso, String calidad) {
		return new FuenteRegistro(0, id, 1, null, anioIngreso, null, null, null, null, null, calidad, null, null, null, null);
	}

	static FuenteRegistro oferta(String id, String titulo, int anioIngreso, LocalDate egreso, String forma,
			String unidad, String depIngreso, String depEgreso) {
		return new FuenteRegistro(1, id, 1, titulo, anioIngreso, egreso, forma, unidad, depIngreso, depEgreso,
				null, null, null, null, null);
	}

	static FuenteRegistro actividad(String id, int seq, String tipo, LocalDate fecha, String codigo) {
		return new FuenteRegistro(2, id, seq, null, null, null, null, null, null, null, tipo, fecha, codigo, null, null);
	}

	static FuenteRegistro regularidad(String id, int seq, String tipo, Integer anioCursada, String depCursada) {
		return new FuenteRegistro(3, id, seq, null, null, null, null, null, null, null, tipo, null, null,
				anioCursada, depCursada);
	}

	static FuenteRegistro movilidad(String id, String motivo) {
		return new FuenteRegistro(13, id, 1, null, null, null, null, null, null, null, motivo, null, null, null, null);
	}

	static FuenteRegistro desde(ResultSet rs) throws SQLException {
		return new FuenteRegistro(
				rs.getInt("archivo"),
				rs.getString("alumno_id"),
				rs.getInt("seq"),
				rs.getString("codigo_titulo"),
				rs.getObject("anio_ingreso", Integer.class),
				rs.getObject("fecha_egreso", LocalDate.class),
				rs.getString("forma_ingreso"),
				rs.getString("unidad_academica"),
				rs.getString("dependencia_ingreso"),
				rs.getString("dependencia_egreso"),
				rs.getString("tipo"),
				rs.getObject("fecha", LocalDate.class),
				rs.getString("codigo_actividad"),
				rs.getObject("anio_cursada", Integer.class),
				rs.getString("dependencia_cursada"));
	}
}
