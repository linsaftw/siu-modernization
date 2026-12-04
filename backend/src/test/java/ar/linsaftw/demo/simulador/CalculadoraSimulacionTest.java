package ar.linsaftw.demo.simulador;

import ar.linsaftw.demo.simulador.ModeloSimulacion.CodigoViolacion;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Comision;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Docente;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Entrada;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Restriccion;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Resultado;
import ar.linsaftw.demo.simulador.ModeloSimulacion.TipoRestriccion;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Calculo puro del simulador W03. Datos sinteticos; la semilla 2027 hace determinista la generacion. */
class CalculadoraSimulacionTest {

	private static final BigDecimal U10 = new BigDecimal("0.1000");

	@Test
	void separaContratadasReportadasYAsignadasYCalculaCobertura() {
		Resultado r = CalculadoraSimulacion.calcular(escenarioBase(List.of(
				restriccion(TipoRestriccion.HORAS_FRENTE_MAX_DOCENTE, null, "10"))));

		assertThat(r.horasContratadasTotal()).isEqualByComparingTo("38.00");
		assertThat(r.horasReportadasTotal()).isEqualByComparingTo("18.00");
		// DOC-02 no tiene horas reportadas; DOC-03 reporta 0 y eso cuenta como reporte.
		assertThat(r.docentesSinReporte()).isEqualTo(1);
		assertThat(r.horasFrenteRequeridas()).isEqualByComparingTo("20.00");
		assertThat(r.horasFrenteAsignadas()).isEqualByComparingTo("14.00");
		assertThat(r.coberturaFrentePct()).isEqualByComparingTo("70.00");
		assertThat(r.horasNoDocentesRequeridas()).isEqualByComparingTo("10.00");
		assertThat(r.horasNoDocentesAsignadas()).isEqualByComparingTo("7.00");
		assertThat(r.horasAsignadasSemana().base()).isEqualByComparingTo("21.00");
		assertThat(r.alcance()).contains("No constituye decision laboral");
	}

	@Test
	void marcaSinCupoSinDocenteYRestriccionesSinDecidirPersonas() {
		Resultado r = CalculadoraSimulacion.calcular(escenarioBase(List.of(
				restriccion(TipoRestriccion.HORAS_TOTAL_MAX_DOCENTE, null, "10"),
				restriccion(TipoRestriccion.COMISIONES_MINIMAS_MATERIA, "MAT-C", "1"))));

		assertThat(r.sinCupoBase()).isEqualTo(10);
		assertThat(r.violaciones()).extracting(v -> v.codigo())
				.contains(CodigoViolacion.SIN_CUPO, CodigoViolacion.SIN_DOCENTE,
						CodigoViolacion.TOTAL_SUPERA_MAXIMO, CodigoViolacion.COMISIONES_INSUFICIENTES);
		assertThat(r.violaciones()).extracting(v -> v.codigo())
				.doesNotContain(CodigoViolacion.ASIGNADO_SUPERA_CONTRATADO);
	}

	@Test
	void incertidumbreEsBandaSimetricaSobreHorasYCosto() {
		Resultado r = CalculadoraSimulacion.calcular(escenarioBase(List.of()));

		// Base 21.00 horas/semana, u = 0.10, 10 semanas, costo 2.00 por hora.
		assertThat(r.horasAsignadasSemana().bajo()).isEqualByComparingTo("18.90");
		assertThat(r.horasAsignadasSemana().alto()).isEqualByComparingTo("23.10");
		assertThat(r.costoAsignado().base()).isEqualByComparingTo("420.00");
		assertThat(r.costoAsignado().bajo()).isEqualByComparingTo("378.00");
		assertThat(r.costoAsignado().alto()).isEqualByComparingTo("462.00");
		assertThat(r.costoContratadoBase()).isEqualByComparingTo("760.00");
	}

	@Test
	void sobreCupoAltoUsaCotaSuperiorDeAlumnos() {
		// 28 alumnos con cupo 30 y u=0.10 -> ceil(30.8)=31 -> 1 alumno sin cupo en el rango alto.
		Entrada e = entrada(List.of(
						docente("DOC-01", "40", null)),
				List.of(comision("MAT-X", "C1", 30, 28, "4", "2", "DOC-01")), List.of());
		Resultado r = CalculadoraSimulacion.calcular(e);

		assertThat(r.sinCupoBase()).isZero();
		assertThat(r.sinCupoAlto()).isEqualTo(1);
		assertThat(r.violaciones()).isEmpty();
	}

	@Test
	void coberturaNuloSinDemanda() {
		Resultado r = CalculadoraSimulacion.calcular(entrada(List.of(docente("DOC-01", "10", null)), List.of(),
				List.of()));

		assertThat(r.coberturaFrentePct()).isNull();
		assertThat(r.coberturaNoDocentesPct()).isNull();
		assertThat(r.docentes().getFirst().utilizacionContratadaPct()).isEqualByComparingTo("0.00");
	}

	@Test
	void asignadoSuperaContratadoGeneraBanderaSinRecomendacion() {
		Resultado r = CalculadoraSimulacion.calcular(entrada(
				List.of(docente("DOC-01", "5", "5")),
				List.of(comision("MAT-A", "C1", 30, 20, "4", "2", "DOC-01")), List.of()));

		assertThat(r.violaciones()).extracting(v -> v.codigo()).containsExactly(CodigoViolacion.ASIGNADO_SUPERA_CONTRATADO);
		assertThat(r.docentes().getFirst().brechaReportadaVsAsignada()).isEqualByComparingTo("-1.00");
	}

	@Test
	void hashEsEstableIndependienteDelOrdenYDelNombre() {
		Entrada a = escenarioBase(List.of(restriccion(TipoRestriccion.HORAS_FRENTE_MAX_DOCENTE, null, "10")));
		List<Docente> docentesInvertidos = new ArrayList<>(a.docentes());
		Collections.reverse(docentesInvertidos);
		List<Comision> comisionesInvertidas = new ArrayList<>(a.comisiones());
		Collections.reverse(comisionesInvertidas);
		Entrada b = new Entrada("otro nombre", a.semanasDictado(), a.costoHoraReferencia(), a.incertidumbre(),
				docentesInvertidos, comisionesInvertidas, a.restricciones());

		String hash = CalculadoraSimulacion.calcular(a).hashEntradas();
		assertThat(hash).hasSize(64).isEqualTo(CalculadoraSimulacion.calcular(b).hashEntradas());
		assertThat(CalculadoraSimulacion.hashEntradas(a)).isEqualTo(hash);
	}

	@Test
	void rechazaEntradasInvalidas() {
		assertThatThrownBy(() -> CalculadoraSimulacion.calcular(entrada(
				List.of(docente("DOC-01", "10", null), docente("DOC-01", "5", null)), List.of(), List.of())))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("duplicado");
		assertThatThrownBy(() -> CalculadoraSimulacion.calcular(entrada(List.of(),
				List.of(comision("MAT-A", "C1", 30, 20, "4", "2", "DOC-99")), List.of())))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("docente inexistente");
		assertThatThrownBy(() -> CalculadoraSimulacion.calcular(new Entrada("x", 21, BigDecimal.ONE, U10,
				List.of(), List.of(), List.of())))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("semanasDictado");
	}

	/**
	 * Generacion sintetica con semilla 2027. Invariantes: la carga asignada nunca supera la requerida,
	 * la cobertura queda en 0..100, la suma por docente coincide con la global y el hash no varia.
	 */
	@Test
	void datosSinteticosSemilla2027CumplenInvariantes() {
		Random rnd = new Random(2027L);
		List<Docente> docentes = new ArrayList<>();
		for (int i = 1; i <= 8; i++) {
			docentes.add(docente(String.format("DOC-%02d", i), String.valueOf(10 + rnd.nextInt(30)),
					rnd.nextInt(5) == 0 ? null : String.valueOf(8 + rnd.nextInt(30))));
		}
		List<Comision> comisiones = new ArrayList<>();
		for (int i = 1; i <= 25; i++) {
			String docente = rnd.nextInt(6) == 0 ? null : String.format("DOC-%02d", 1 + rnd.nextInt(8));
			comisiones.add(comision(String.format("MAT-%02d", 1 + rnd.nextInt(6)), "C" + i,
					20 + rnd.nextInt(20), rnd.nextInt(45), String.valueOf(2 + rnd.nextInt(6)),
					String.valueOf(rnd.nextInt(4)), docente));
		}
		Entrada e = entrada(docentes, comisiones, List.of(
				restriccion(TipoRestriccion.HORAS_FRENTE_MAX_DOCENTE, null, "16")));

		Resultado r = CalculadoraSimulacion.calcular(e);
		BigDecimal sumaDocentes = r.docentes().stream().map(d -> d.horasAsignadasTotal())
				.reduce(BigDecimal.ZERO, BigDecimal::add);

		assertThat(r.horasFrenteAsignadas()).isLessThanOrEqualTo(r.horasFrenteRequeridas());
		assertThat(r.coberturaFrentePct()).isBetween(BigDecimal.ZERO, BigDecimal.valueOf(100));
		assertThat(sumaDocentes).isEqualByComparingTo(r.horasFrenteAsignadas().add(r.horasNoDocentesAsignadas()));
		assertThat(r.hashEntradas()).isEqualTo(CalculadoraSimulacion.calcular(e).hashEntradas());
		assertThat(r.comisiones()).hasSize(25);
	}

	// ---- Fixtures sinteticas ----

	private static Entrada escenarioBase(List<Restriccion> restricciones) {
		return entrada(
				List.of(docente("DOC-01", "20", "18"), docente("DOC-02", "10", null), docente("DOC-03", "8", "0")),
				List.of(
						comision("MAT-A", "C1", 30, 25, "4", "2", "DOC-01"),
						comision("MAT-A", "C2", 30, 40, "4", "2", "DOC-01"),
						comision("MAT-B", "C1", 20, 15, "6", "3", null),
						comision("MAT-B", "C2", 20, 18, "6", "3", "DOC-02")),
				restricciones);
	}

	private static Entrada entrada(List<Docente> docentes, List<Comision> comisiones, List<Restriccion> restr) {
		return new Entrada("Escenario sintetico", 10, new BigDecimal("2.00"), U10, docentes, comisiones, restr);
	}

	private static Docente docente(String codigo, String contratadas, String reportadas) {
		return new Docente(UUID.nameUUIDFromBytes(codigo.getBytes()), codigo, new BigDecimal(contratadas),
				reportadas == null ? null : new BigDecimal(reportadas));
	}

	private static Comision comision(String materia, String cod, int cupo, int alumnos, String frente, String noDoc,
			String docente) {
		return new Comision(UUID.nameUUIDFromBytes((materia + cod).getBytes()), materia, cod, cupo, alumnos,
				new BigDecimal(frente), new BigDecimal(noDoc), docente);
	}

	private static Restriccion restriccion(TipoRestriccion tipo, String materia, String valor) {
		return new Restriccion(UUID.nameUUIDFromBytes((tipo + String.valueOf(materia)).getBytes()), tipo, materia,
				new BigDecimal(valor));
	}
}
