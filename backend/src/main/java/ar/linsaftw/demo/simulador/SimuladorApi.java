package ar.linsaftw.demo.simulador;

import ar.linsaftw.demo.simulador.ModeloSimulacion.Resultado;
import ar.linsaftw.demo.simulador.ModeloSimulacion.TipoRestriccion;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** Contratos HTTP del simulador W03 bajo /api/demo/v1/simulador. Montos y horas en BigDecimal. */
public final class SimuladorApi {

	private SimuladorApi() {
	}

	public record SolicitudEscenario(
			@NotBlank @Size(max = 32) String institucion,
			@NotBlank @Size(max = 16) String periodo,
			@NotBlank @Size(max = 160) String nombre,
			@Min(1) @Max(20) int semanasDictado,
			@NotNull @DecimalMin("0.00") @Digits(integer = 10, fraction = 2) BigDecimal costoHoraReferencia,
			@DecimalMin("0.0000") @DecimalMax("0.5000") @Digits(integer = 1, fraction = 4) BigDecimal incertidumbre) {
	}

	public record SolicitudDocente(
			@NotBlank @Size(max = 32) String codigo,
			@NotNull @DecimalMin("0.00") @Digits(integer = 4, fraction = 2) BigDecimal horasContratadas,
			@DecimalMin("0.00") @Digits(integer = 4, fraction = 2) BigDecimal horasReportadas) {
	}

	public record SolicitudComision(
			@NotBlank @Size(max = 32) String materia,
			@NotBlank @Size(max = 32) String comision,
			@Min(1) int cupoMaximo,
			@Min(0) int alumnosEsperados,
			@NotNull @DecimalMin("0.00") @Digits(integer = 4, fraction = 2) BigDecimal horasFrenteSemana,
			@NotNull @DecimalMin("0.00") @Digits(integer = 4, fraction = 2) BigDecimal horasNoDocentesSemana,
			@Size(max = 32) String docenteCodigo) {
	}

	/** docenteCodigo null o vacio deja la comision sin docente asignado. */
	public record SolicitudAsignacion(@Size(max = 32) String docenteCodigo) {
	}

	public record SolicitudRestriccion(
			@NotNull TipoRestriccion tipo,
			@Size(max = 32) String materia,
			@NotNull @DecimalMin("0.00") @Digits(integer = 6, fraction = 2) BigDecimal valor) {
	}

	public record EscenarioVista(UUID id, String institucion, String periodo, String nombre, int semanasDictado,
			BigDecimal costoHoraReferencia, BigDecimal incertidumbre, long version, OffsetDateTime creadoEn) {
	}

	public record DocenteVista(UUID id, String codigo, BigDecimal horasContratadas, BigDecimal horasReportadas) {
	}

	public record ComisionVista(UUID id, String materia, String comision, int cupoMaximo, int alumnosEsperados,
			BigDecimal horasFrenteSemana, BigDecimal horasNoDocentesSemana, String docenteCodigo) {
	}

	public record RestriccionVista(UUID id, TipoRestriccion tipo, String materia, BigDecimal valor) {
	}

	public record EscenarioDetalle(EscenarioVista escenario, List<DocenteVista> docentes,
			List<ComisionVista> comisiones, List<RestriccionVista> restricciones) {
	}

	/** Corrida persistida: version del escenario y hash de entradas permiten reproducirla. */
	public record CorridaVista(UUID id, long escenarioVersion, String hashEntradas, BigDecimal horasContratadasTotal,
			BigDecimal horasAsignadasSemana, BigDecimal costoBase, int violaciones, OffsetDateTime creadoEn) {
	}

	public record CorridaConResultado(CorridaVista corrida, Resultado resultado) {
	}
}
