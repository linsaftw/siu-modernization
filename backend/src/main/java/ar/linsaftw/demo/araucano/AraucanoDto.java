package ar.linsaftw.demo.araucano;

import java.util.List;
import java.util.Map;

/** DTOs de la API propia /api/demo/v1/araucano. Sin datos nominales. */
public final class AraucanoDto {

	private AraucanoDto() {
	}

	public record Pagina<T>(List<T> items, long total, int page, int limit) {
	}

	public record Institucion(String codigo, String nombre, boolean activa) {
	}

	public record InstitucionSolicitud(String nombre, Boolean activa) {
	}

	public record Titulo(String codigo, String nombre, boolean activo) {
	}

	public record TituloSolicitud(String nombre, Boolean activo) {
	}

	public record ExportacionSolicitud(List<Integer> archivos, String codificacion) {
	}

	public record Exportacion(long id, int periodoAnio, int archivo, String layoutVersion, String codificacion,
			int registros, String sha256) {
	}

	public record SinteticoResultado(int periodoAnio, int catalogoInsertado, int registrosInsertados,
			int registrosExistentes, Map<Integer, Integer> registrosPorArchivo) {
	}

	public record Borrado(int periodoAnio, int registrosBorrados, int exportacionesBorradas) {
	}
}
