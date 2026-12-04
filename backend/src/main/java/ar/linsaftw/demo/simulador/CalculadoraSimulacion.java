package ar.linsaftw.demo.simulador;

import ar.linsaftw.demo.simulador.ModeloSimulacion.CodigoViolacion;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Comision;
import ar.linsaftw.demo.simulador.ModeloSimulacion.ComisionResultado;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Docente;
import ar.linsaftw.demo.simulador.ModeloSimulacion.DocenteResultado;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Entrada;
import ar.linsaftw.demo.simulador.ModeloSimulacion.MateriaResultado;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Rango;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Restriccion;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Resultado;
import ar.linsaftw.demo.simulador.ModeloSimulacion.TipoRestriccion;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Violacion;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;

/**
 * Calculo puro y determinista del simulador W03 (sin I/O, sin reloj, sin azar).
 * Mismas entradas producen mismo resultado y mismo hash; por eso una corrida es reproducible.
 *
 * Reglas:
 * - horas frente a alumnos y horas no docentes se suman por separado;
 * - una comision sin docente asignado cuenta como demanda no cubierta;
 * - la incertidumbre es una banda simetrica +-u sobre horas y costo, y una cota superior sobre alumnos
 *   (ceil(alumnos*(1+u))) para medir sobre-cupo posible;
 * - las banderas de violacion describen restricciones del escenario, no decisiones laborales.
 */
public final class CalculadoraSimulacion {

	public static final String ALCANCE = "Simulacion sintetica de carga docente y cupos. "
			+ "No constituye decision laboral, liquidacion salarial ni recomendacion sobre personas.";

	private static final int ESCALA = 2;
	private static final BigDecimal CIEN = BigDecimal.valueOf(100);
	private static final BigDecimal UNO = BigDecimal.ONE;
	private static final BigDecimal MAX_INCERTIDUMBRE = new BigDecimal("0.5000");

	private CalculadoraSimulacion() {
	}

	public static Resultado calcular(Entrada entrada) {
		validar(entrada);
		BigDecimal u = entrada.incertidumbre();
		BigDecimal factorCosto = BigDecimal.valueOf(entrada.semanasDictado()).multiply(entrada.costoHoraReferencia());

		Map<String, Docente> docentes = new TreeMap<>();
		entrada.docentes().forEach(d -> docentes.put(d.codigo(), d));

		List<Comision> comisiones = entrada.comisiones().stream()
				.sorted(Comparator.comparing(Comision::materia).thenComparing(Comision::comision))
				.toList();
		List<Restriccion> restricciones = entrada.restricciones().stream()
				.sorted(Comparator.comparing((Restriccion r) -> r.tipo().name())
						.thenComparing(r -> r.materia() == null ? "" : r.materia())
						.thenComparing(Restriccion::valor))
				.toList();

		List<Violacion> violaciones = new ArrayList<>();
		List<ComisionResultado> comisionesRes = new ArrayList<>();
		Map<String, Acumulado> porDocente = new TreeMap<>();
		Map<String, AcumuladoMateria> porMateria = new TreeMap<>();

		BigDecimal frenteReq = BigDecimal.ZERO;
		BigDecimal noDocReq = BigDecimal.ZERO;
		BigDecimal frenteAsig = BigDecimal.ZERO;
		BigDecimal noDocAsig = BigDecimal.ZERO;
		int sinCupoBaseTotal = 0;
		int sinCupoAltoTotal = 0;

		for (Comision c : comisiones) {
			boolean cubierta = c.docenteCodigo() != null;
			int sinCupoBase = Math.max(0, c.alumnosEsperados() - c.cupoMaximo());
			int alumnosAlto = new BigDecimal(c.alumnosEsperados()).multiply(UNO.add(u))
					.setScale(0, RoundingMode.CEILING).intValueExact();
			int sinCupoAlto = Math.max(0, alumnosAlto - c.cupoMaximo());
			sinCupoBaseTotal += sinCupoBase;
			sinCupoAltoTotal += sinCupoAlto;

			frenteReq = frenteReq.add(c.horasFrente());
			noDocReq = noDocReq.add(c.horasNoDocentes());

			AcumuladoMateria am = porMateria.computeIfAbsent(c.materia(), k -> new AcumuladoMateria());
			am.comisiones++;
			am.alumnos += c.alumnosEsperados();
			am.cupo += c.cupoMaximo();
			am.sinCupo += sinCupoBase;
			am.frenteReq = am.frenteReq.add(c.horasFrente());

			if (cubierta) {
				Docente d = docentes.get(c.docenteCodigo());
				if (d == null) {
					throw new IllegalArgumentException("docente inexistente en la entrada: " + c.docenteCodigo());
				}
				Acumulado a = porDocente.computeIfAbsent(d.codigo(), k -> new Acumulado());
				a.comisiones++;
				a.frente = a.frente.add(c.horasFrente());
				a.noDocentes = a.noDocentes.add(c.horasNoDocentes());
				frenteAsig = frenteAsig.add(c.horasFrente());
				noDocAsig = noDocAsig.add(c.horasNoDocentes());
				am.frenteAsig = am.frenteAsig.add(c.horasFrente());
			} else {
				violacion(violaciones, CodigoViolacion.SIN_DOCENTE, "comision", referencia(c));
			}

			if (sinCupoBase > 0) {
				violacion(violaciones, CodigoViolacion.SIN_CUPO, "comision", referencia(c));
			}
			for (Restriccion r : restricciones) {
				BigDecimal cupo = BigDecimal.valueOf(c.cupoMaximo());
				if (r.tipo() == TipoRestriccion.CUPO_MAXIMO_COMISION && aplica(r, c.materia())
						&& cupo.compareTo(r.valor()) > 0) {
					violacion(violaciones, CodigoViolacion.CUPO_SUPERA_MAXIMO, "comision", referencia(c));
				}
				if (r.tipo() == TipoRestriccion.CUPO_MINIMO_COMISION && aplica(r, c.materia())
						&& cupo.compareTo(r.valor()) < 0) {
					violacion(violaciones, CodigoViolacion.CUPO_BAJO_MINIMO, "comision", referencia(c));
				}
			}
			comisionesRes.add(new ComisionResultado(c.materia(), c.comision(), c.cupoMaximo(), c.alumnosEsperados(),
					sinCupoBase, sinCupoAlto, c.docenteCodigo(), cubierta));
		}

		// Docentes: contratadas vs asignadas vs reportadas. Se evalua tambien quien no tiene comisiones.
		List<DocenteResultado> docentesRes = new ArrayList<>();
		BigDecimal contratadasTotal = BigDecimal.ZERO;
		BigDecimal reportadasTotal = BigDecimal.ZERO;
		int sinReporte = 0;
		for (Docente d : docentes.values()) {
			Acumulado a = porDocente.getOrDefault(d.codigo(), new Acumulado());
			BigDecimal total = a.frente.add(a.noDocentes);
			contratadasTotal = contratadasTotal.add(d.horasContratadas());
			if (d.horasReportadas() == null) {
				sinReporte++;
			} else {
				reportadasTotal = reportadasTotal.add(d.horasReportadas());
			}

			for (Restriccion r : restricciones) {
				if (r.tipo() == TipoRestriccion.HORAS_FRENTE_MAX_DOCENTE && a.frente.compareTo(r.valor()) > 0) {
					violacion(violaciones, CodigoViolacion.FRENTE_SUPERA_MAXIMO, "docente", d.codigo());
				}
				if (r.tipo() == TipoRestriccion.HORAS_TOTAL_MAX_DOCENTE && total.compareTo(r.valor()) > 0) {
					violacion(violaciones, CodigoViolacion.TOTAL_SUPERA_MAXIMO, "docente", d.codigo());
				}
			}
			if (total.compareTo(d.horasContratadas()) > 0) {
				violacion(violaciones, CodigoViolacion.ASIGNADO_SUPERA_CONTRATADO, "docente", d.codigo());
			}

			docentesRes.add(new DocenteResultado(d.codigo(), s(d.horasContratadas()), s(d.horasReportadas()),
					a.comisiones, s(a.frente), s(a.noDocentes), s(total),
					pct(total, d.horasContratadas()),
					d.horasReportadas() == null ? null : s(d.horasReportadas().subtract(total))));
		}

		// Materias: incluye materias con restriccion de minimo aunque no tengan comisiones cargadas.
		for (Restriccion r : restricciones) {
			if (r.tipo() == TipoRestriccion.COMISIONES_MINIMAS_MATERIA) {
				AcumuladoMateria am = porMateria.get(r.materia());
				int existentes = am == null ? 0 : am.comisiones;
				if (BigDecimal.valueOf(existentes).compareTo(r.valor()) < 0) {
					violacion(violaciones, CodigoViolacion.COMISIONES_INSUFICIENTES, "materia", r.materia());
				}
			}
		}
		List<MateriaResultado> materiasRes = new ArrayList<>();
		for (Map.Entry<String, AcumuladoMateria> e : porMateria.entrySet()) {
			AcumuladoMateria am = e.getValue();
			materiasRes.add(new MateriaResultado(e.getKey(), am.comisiones, am.alumnos, am.cupo, am.sinCupo,
					s(am.frenteReq), s(am.frenteAsig), pct(am.frenteAsig, am.frenteReq)));
		}

		BigDecimal asignadoTotal = frenteAsig.add(noDocAsig);
		Rango horasRango = banda(asignadoTotal, u);
		Rango costoRango = new Rango(
				s(horasRango.bajo().multiply(factorCosto)),
				s(horasRango.base().multiply(factorCosto)),
				s(horasRango.alto().multiply(factorCosto)));

		return new Resultado(
				hashEntradas(entrada),
				ALCANCE,
				s(contratadasTotal),
				s(reportadasTotal),
				sinReporte,
				s(frenteReq),
				s(noDocReq),
				s(frenteAsig),
				s(noDocAsig),
				pct(frenteAsig, frenteReq),
				pct(noDocAsig, noDocReq),
				sinCupoBaseTotal,
				sinCupoAltoTotal,
				horasRango,
				s(contratadasTotal.multiply(factorCosto)),
				costoRango,
				comisionesRes,
				docentesRes,
				materiasRes,
				List.copyOf(violaciones));
	}

	/** Hash SHA-256 (hex minuscula, 64 caracteres) de las entradas numericas y de estructura, sin ids ni nombre. */
	public static String hashEntradas(Entrada entrada) {
		StringBuilder sb = new StringBuilder();
		sb.append("v1|").append(entrada.semanasDictado()).append('|').append(num(entrada.costoHoraReferencia()))
				.append('|').append(num(entrada.incertidumbre())).append('\n');
		entrada.docentes().stream().sorted(Comparator.comparing(Docente::codigo)).forEach(d -> sb.append("D|")
				.append(d.codigo()).append('|').append(num(d.horasContratadas())).append('|')
				.append(d.horasReportadas() == null ? "-" : num(d.horasReportadas())).append('\n'));
		entrada.comisiones().stream()
				.sorted(Comparator.comparing(Comision::materia).thenComparing(Comision::comision))
				.forEach(c -> sb.append("C|").append(c.materia()).append('|').append(c.comision()).append('|')
						.append(c.cupoMaximo()).append('|').append(c.alumnosEsperados()).append('|')
						.append(num(c.horasFrente())).append('|').append(num(c.horasNoDocentes())).append('|')
						.append(c.docenteCodigo() == null ? "-" : c.docenteCodigo()).append('\n'));
		entrada.restricciones().stream()
				.sorted(Comparator.comparing((Restriccion r) -> r.tipo().name())
						.thenComparing(r -> r.materia() == null ? "" : r.materia())
						.thenComparing(Restriccion::valor))
				.forEach(r -> sb.append("R|").append(r.tipo().name()).append('|')
						.append(r.materia() == null ? "-" : r.materia()).append('|').append(num(r.valor()))
						.append('\n'));
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256")
					.digest(sb.toString().getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(digest);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 no disponible en la JVM", e);
		}
	}

	static void validar(Entrada e) {
		Objects.requireNonNull(e, "entrada");
		if (e.semanasDictado() < 1 || e.semanasDictado() > 20) {
			throw new IllegalArgumentException("semanasDictado fuera de 1..20");
		}
		if (e.costoHoraReferencia() == null || e.costoHoraReferencia().signum() < 0) {
			throw new IllegalArgumentException("costoHoraReferencia debe ser >= 0");
		}
		if (e.incertidumbre() == null || e.incertidumbre().signum() < 0
				|| e.incertidumbre().compareTo(MAX_INCERTIDUMBRE) > 0) {
			throw new IllegalArgumentException("incertidumbre fuera de 0..0.5000");
		}
		var codigosDocente = new java.util.HashSet<String>();
		for (Docente d : e.docentes()) {
			if (!codigosDocente.add(d.codigo())) {
				throw new IllegalArgumentException("codigo de docente duplicado: " + d.codigo());
			}
			if (d.horasContratadas().signum() < 0) {
				throw new IllegalArgumentException("horas contratadas negativas: " + d.codigo());
			}
		}
		var clavesComision = new java.util.HashSet<String>();
		for (Comision c : e.comisiones()) {
			if (!clavesComision.add(c.materia() + "/" + c.comision())) {
				throw new IllegalArgumentException("comision duplicada: " + referencia(c));
			}
			if (c.cupoMaximo() <= 0 || c.alumnosEsperados() < 0) {
				throw new IllegalArgumentException("cupo o alumnos fuera de rango: " + referencia(c));
			}
			if (c.horasFrente().signum() < 0 || c.horasNoDocentes().signum() < 0) {
				throw new IllegalArgumentException("horas negativas: " + referencia(c));
			}
		}
		for (Restriccion r : e.restricciones()) {
			if (r.valor() == null || r.valor().signum() < 0) {
				throw new IllegalArgumentException("valor de restriccion negativo: " + r.tipo());
			}
			if (r.tipo() == TipoRestriccion.COMISIONES_MINIMAS_MATERIA && r.materia() == null) {
				throw new IllegalArgumentException("COMISIONES_MINIMAS_MATERIA requiere materia");
			}
		}
	}

	/** Banda simetrica +-u alrededor del valor base. Redondeada a dos decimales. */
	static Rango banda(BigDecimal base, BigDecimal u) {
		return new Rango(s(base.multiply(UNO.subtract(u))), s(base), s(base.multiply(UNO.add(u))));
	}

	private static boolean aplica(Restriccion r, String materia) {
		return r.materia() == null || r.materia().equals(materia);
	}

	private static void violacion(List<Violacion> lista, CodigoViolacion codigo, String entidad, String ref) {
		lista.add(new Violacion(codigo, entidad, ref));
	}

	private static String referencia(Comision c) {
		return c.materia() + "/" + c.comision();
	}

	static BigDecimal s(BigDecimal v) {
		return v == null ? null : v.setScale(ESCALA, RoundingMode.HALF_UP);
	}

	private static BigDecimal pct(BigDecimal parte, BigDecimal total) {
		if (total == null || total.signum() == 0) {
			return null;
		}
		return parte.multiply(CIEN).divide(total, ESCALA, RoundingMode.HALF_UP);
	}

	private static String num(BigDecimal v) {
		return v.stripTrailingZeros().toPlainString();
	}

	private static final class Acumulado {
		int comisiones;
		BigDecimal frente = BigDecimal.ZERO;
		BigDecimal noDocentes = BigDecimal.ZERO;
	}

	private static final class AcumuladoMateria {
		int comisiones;
		int alumnos;
		int cupo;
		int sinCupo;
		BigDecimal frenteReq = BigDecimal.ZERO;
		BigDecimal frenteAsig = BigDecimal.ZERO;
	}
}
