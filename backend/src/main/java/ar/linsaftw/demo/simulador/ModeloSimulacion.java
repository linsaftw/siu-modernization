package ar.linsaftw.demo.simulador;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Tipos de entrada y salida del simulador W03. Todo es sintetico; ningun campo identifica personas reales.
 * Las horas contratadas, las horas reportadas y las horas asignadas se mantienen separadas a proposito.
 */
public final class ModeloSimulacion {

	private ModeloSimulacion() {
	}

	public enum TipoRestriccion {
		CUPO_MINIMO_COMISION,
		CUPO_MAXIMO_COMISION,
		HORAS_FRENTE_MAX_DOCENTE,
		HORAS_TOTAL_MAX_DOCENTE,
		COMISIONES_MINIMAS_MATERIA
	}

	public enum CodigoViolacion {
		SIN_CUPO,
		SIN_DOCENTE,
		CUPO_SUPERA_MAXIMO,
		CUPO_BAJO_MINIMO,
		FRENTE_SUPERA_MAXIMO,
		TOTAL_SUPERA_MAXIMO,
		ASIGNADO_SUPERA_CONTRATADO,
		COMISIONES_INSUFICIENTES
	}

	/** Docente sintetico. horasReportadas puede ser null cuando no hay actividad informada. */
	public record Docente(UUID id, String codigo, BigDecimal horasContratadas, BigDecimal horasReportadas) {
	}

	/** Comision con demanda de alumnos y horas semanales. docenteCodigo null significa sin docente asignado. */
	public record Comision(UUID id, String materia, String comision, int cupoMaximo, int alumnosEsperados,
			BigDecimal horasFrente, BigDecimal horasNoDocentes, String docenteCodigo) {
	}

	/** Restriccion del escenario. materia null aplica a todas las materias (salvo COMISIONES_MINIMAS_MATERIA). */
	public record Restriccion(UUID id, TipoRestriccion tipo, String materia, BigDecimal valor) {
	}

	/** Entrada completa de un escenario. incertidumbre es fraccion (0.10 = +-10 %). */
	public record Entrada(String nombre, int semanasDictado, BigDecimal costoHoraReferencia, BigDecimal incertidumbre,
			List<Docente> docentes, List<Comision> comisiones, List<Restriccion> restricciones) {
	}

	/** Bandera de restriccion o consistencia. No es una recomendacion laboral. */
	public record Violacion(CodigoViolacion codigo, String entidad, String referencia) {
	}

	public record Rango(BigDecimal bajo, BigDecimal base, BigDecimal alto) {
	}

	public record DocenteResultado(String codigo, BigDecimal horasContratadas, BigDecimal horasReportadas,
			int comisionesAsignadas, BigDecimal horasAsignadasFrente, BigDecimal horasAsignadasNoDocentes,
			BigDecimal horasAsignadasTotal, BigDecimal utilizacionContratadaPct, BigDecimal brechaReportadaVsAsignada) {
	}

	public record MateriaResultado(String materia, int comisiones, int alumnosEsperados, int cupoTotal, int sinCupoBase,
			BigDecimal horasFrenteRequeridas, BigDecimal horasFrenteAsignadas, BigDecimal coberturaFrentePct) {
	}

	public record ComisionResultado(String materia, String comision, int cupoMaximo, int alumnosEsperados,
			int sinCupoBase, int sinCupoAlto, String docenteCodigo, boolean cubierta) {
	}

	/**
	 * Resultado completo. Los porcentajes de cobertura son null cuando no hay demanda (no se inventa 100 %).
	 * costoContratadoBase valora la capacidad contratada; costoAsignado valora la carga asignada en rango.
	 */
	public record Resultado(String hashEntradas, String alcance, BigDecimal horasContratadasTotal,
			BigDecimal horasReportadasTotal, int docentesSinReporte, BigDecimal horasFrenteRequeridas,
			BigDecimal horasNoDocentesRequeridas, BigDecimal horasFrenteAsignadas,
			BigDecimal horasNoDocentesAsignadas, BigDecimal coberturaFrentePct, BigDecimal coberturaNoDocentesPct,
			int sinCupoBase, int sinCupoAlto, Rango horasAsignadasSemana, BigDecimal costoContratadoBase,
			Rango costoAsignado, List<ComisionResultado> comisiones, List<DocenteResultado> docentes,
			List<MateriaResultado> materias, List<Violacion> violaciones) {
	}
}
