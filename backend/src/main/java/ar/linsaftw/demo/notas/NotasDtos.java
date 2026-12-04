package ar.linsaftw.demo.notas;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Contratos HTTP del modulo notas. Importes y notas viajan como texto para evitar perdida de precision. */
public final class NotasDtos {

	private NotasDtos() {
	}

	public record EscalaSolicitud(
			@NotBlank @Size(max = 80) String nombre,
			@NotNull BigDecimal minimo,
			@NotNull BigDecimal maximo,
			@NotNull @Min(0) @Max(2) Integer decimales,
			@NotNull BigDecimal notaAprobacion) {
	}

	public record EscalaRespuesta(
			UUID id,
			String nombre,
			String minimo,
			String maximo,
			int decimales,
			String notaAprobacion) {
	}

	public record ActaSolicitud(
			@NotBlank @Size(max = 64) String comisionId,
			@NotBlank @Size(max = 16) String periodo,
			@NotNull UUID escalaId,
			@NotEmpty @Size(max = 500) List<@NotBlank @Size(max = 64) String> inscripcionIds) {
	}

	/** Exactamente uno: {@code valor} (coma o punto) o {@code ausente=true}. */
	public record NotaSolicitud(String valor, Boolean ausente) {
	}

	public record MotivoSolicitud(@NotBlank @Size(min = 10, max = 500) String motivo) {
	}

	public record CorreccionSolicitud(
			@NotBlank @Size(min = 10, max = 500) String motivo,
			String valor,
			Boolean ausente) {
	}

	public record CalificacionRespuesta(
			String inscripcionId,
			String valor,
			String valorFormateado,
			boolean ausente,
			Boolean aprobado) {
	}

	public record ActaRespuesta(
			UUID id,
			String comisionId,
			String periodo,
			String estado,
			EscalaRespuesta escala,
			Instant creadaEn,
			Instant cerradaEn,
			long pendientes,
			List<CalificacionRespuesta> calificaciones) {
	}

	public record HistorialRespuesta(
			Long id,
			String inscripcionId,
			String tipo,
			String antes,
			String despues,
			String motivo,
			String actor,
			Instant ocurridoEn) {
	}

	/**
	 * Acta vista por comision (GET /notas/comisiones/{id}/acta). Escala en numeros JSON, como la consume
	 * la UI docente. Datos de alumno solo seudonimos sinteticos: legajo y nombre sintetico.
	 */
	public record ActaComisionRespuesta(UUID actaId, String estado, EscalaComisionRespuesta escala,
			List<AlumnoActaRespuesta> alumnos) {
	}

	public record EscalaComisionRespuesta(BigDecimal minimo, BigDecimal maximo, int decimales,
			BigDecimal notaAprobacion) {
	}

	public record AlumnoActaRespuesta(String inscripcionId, String legajoSintetico, String nombreSintetico,
			String calificacion) {
	}
}
