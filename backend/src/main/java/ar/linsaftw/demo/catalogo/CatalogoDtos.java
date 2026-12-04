package ar.linsaftw.demo.catalogo;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

/** Contratos de API del modulo catalogo (namespace /api/demo/v1/catalogo). */
public final class CatalogoDtos {

	private CatalogoDtos() {
	}

	// ---- Solicitudes ----

	public record CrearCarreraRequest(
			@NotBlank @Size(max = 32) String codigo,
			@NotBlank @Size(max = 160) String nombre,
			@NotBlank @Size(max = 160) String tituloOtorgado,
			@Min(1) @Max(10) int duracionAnios) {
	}

	public record CrearPlanRequest(
			@NotBlank @Size(max = 32) String codigo,
			@NotBlank @Size(max = 200) String descripcion,
			@NotNull LocalDate vigenteDesde,
			@NotNull Tipos.EstadoPlan estado,
			@Min(0) int cargaHorariaTotal) {
	}

	public record CrearMateriaRequest(
			@NotBlank @Size(max = 32) String codigo,
			@NotBlank @Size(max = 160) String nombre,
			@Min(1) @Max(10) int anio,
			@NotNull Tipos.Cuatrimestre cuatrimestre,
			@NotNull Tipos.TipoMateria tipo,
			@Min(1) int cargaHoraria) {
	}

	public record AgregarCorrelatividadRequest(
			@NotNull Long materiaId,
			@NotNull Long requiereMateriaId,
			@NotNull Tipos.TipoCorrelatividad tipo) {
	}

	/** Cursada: se listan ids de materias regularizadas y aprobadas; null equivale a lista vacia. */
	public record EvaluarCursadaRequest(
			@NotNull Long materiaId,
			List<Long> regulares,
			List<Long> aprobadas) {
	}

	public record CrearPeriodoRequest(
			@NotBlank @Size(max = 16) String codigo,
			@Min(2000) @Max(2100) int anio,
			@NotNull Tipos.Cuatrimestre cuatrimestre,
			@NotNull LocalDate inicioInscripcion,
			@NotNull LocalDate finInscripcion,
			@NotNull LocalDate inicioClases,
			@NotNull LocalDate finClases,
			@NotNull LocalDate finExamenes) {
	}

	public record CrearComisionRequest(
			@NotBlank @Size(max = 8) String codigo,
			@NotNull Tipos.Turno turno,
			@NotBlank @Size(max = 64) String sede,
			@NotNull List<String> dias,
			@NotNull LocalTime horaInicio,
			@NotNull LocalTime horaFin,
			@NotBlank @Size(max = 120) String docenteSintetico,
			@Min(0) int cupoTotal) {
	}

	public record EmitirCertificadoRequest(
			@NotNull Long planId,
			@NotNull Tipos.TipoCertificado tipo,
			@NotBlank @Pattern(regexp = "DEMO-\\d{4,8}") String legajoSintetico) {
	}

	// ---- Respuestas ----

	public record CarreraDto(Long id, String institucion, String codigo, String nombre, String tituloOtorgado,
			int duracionAnios, Tipos.EstadoCarrera estado) {
	}

	public record PlanDto(Long id, Long carreraId, String codigo, String descripcion, LocalDate vigenteDesde,
			Tipos.EstadoPlan estado, int cargaHorariaTotal) {
	}

	public record MateriaDto(Long id, Long planId, String codigo, String nombre, int anio,
			Tipos.Cuatrimestre cuatrimestre, Tipos.TipoMateria tipo, int cargaHoraria) {
	}

	public record CorrelatividadDto(Long id, Long materiaId, Long requiereMateriaId, Tipos.TipoCorrelatividad tipo) {
	}

	public record FaltanteDto(Long requiereMateriaId, String codigo, String nombre, String motivo) {
	}

	public record EvaluacionCursadaDto(Long materiaId, boolean puedeCursar, List<FaltanteDto> faltantes) {
	}

	public record PeriodoDto(Long id, String codigo, int anio, Tipos.Cuatrimestre cuatrimestre,
			LocalDate inicioInscripcion, LocalDate finInscripcion, LocalDate inicioClases, LocalDate finClases,
			LocalDate finExamenes) {
	}

	/** Oferta vista por el docente titular (GET /catalogo/docentes/me/comisiones). Sin datos de otros docentes. */
	public record ComisionDocenteDto(String id, String materia, String turno, int cupo, int inscriptos,
			List<String> correlativas) {
	}

	public record ComisionesDocenteRespuesta(List<ComisionDocenteDto> comisiones) {
	}

	public record ComisionDto(Long id, Long materiaId, Long periodoId, String codigo, Tipos.Turno turno, String sede,
			List<String> dias, LocalTime horaInicio, LocalTime horaFin, String docenteSintetico, int cupoTotal,
			int cupoOcupado, int cupoDisponible, Tipos.EstadoComision estado) {
	}

	public record TurnoDto(String codigo, String etiqueta, LocalTime horaInicio, LocalTime horaFin) {
	}

	public record ContenidoCertificadoDto(String institucion, String carrera, String tituloOtorgado,
			String plan, LocalDate vigenteDesde, List<MateriaCertificadoDto> materias, String leyenda) {
	}

	public record MateriaCertificadoDto(String codigo, String nombre, int anio, Tipos.Cuatrimestre cuatrimestre,
			Tipos.TipoMateria tipo, int cargaHoraria) {
	}

	public record CertificadoDto(String codigoVerificacion, Tipos.TipoCertificado tipo, Long planId,
			String legajoSintetico, String sha256, ContenidoCertificadoDto contenido) {
	}

	public record VerificacionCertificadoDto(String codigoVerificacion, boolean valido, Tipos.TipoCertificado tipo,
			String legajoSintetico, String sha256Almacenado, String sha256Recalculado) {
	}
}
