package ar.linsaftw.demo.tablero;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * Fixture sintetico y determinista del tablero (semilla 2027). No contiene personas reales:
 * todos los codigos son ficticios y cada fila es un agregado de grupo.
 * Idempotente: ON CONFLICT DO NOTHING sobre las claves unicas.
 */
@Service
class TableroDemoSeeder {

	static final long SEMILLA = 2027L;
	/** Tenants reales de la demo de acceso (SemillaAccesoDemo): analista.a y admin.a ven INST-SINT-A. */
	static final List<String> INSTITUCIONES = List.of("INST-SINT-A", "INST-SINT-B");
	static final List<String> PERIODOS = List.of("2026-1", "2026-2", "2027-1");
	static final List<String> CARRERAS = List.of("CAR-ADM", "CAR-INF");
	/** Carrera con poblacion chica a proposito: 3 ingresantes en total, debe aparecer suprimida (k=5). */
	static final String CARRERA_PEQUENA = "CAR-OPT";
	private static final List<String> TURNOS = List.of("MANANA", "TARDE", "NOCHE");
	private static final List<String> DEDICACIONES = List.of("EXCLUSIVA", "SEMIEXCLUSIVA", "SIMPLE");
	private static final List<Integer> HORAS_POR_CARGO = List.of(40, 20, 10);
	private static final List<String> COHORTES = List.of("2025-1", "2026-1");
	private static final List<String> PERIODOS_OBSERVADOS = List.of("2025-2", "2026-1", "2026-2", "2027-1");

	private final JdbcTemplate jdbc;

	TableroDemoSeeder(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	@Transactional
	void sembrar() {
		sembrar(INSTITUCIONES);
	}

	/** Siembra idempotente para las instituciones dadas (los tests usan tenants propios). */
	@Transactional
	void sembrar(List<String> instituciones) {
		Random random = new Random(SEMILLA);
		sembrarOferta(random, instituciones);
		sembrarRetencion(random, instituciones);
		sembrarDedicaciones(random, instituciones);
	}

	private void sembrarOferta(Random random, List<String> instituciones) {
		List<Object[]> filas = new ArrayList<>();
		for (String institucion : instituciones) {
			for (String periodo : PERIODOS) {
				for (String carrera : CARRERAS) {
					for (int m = 1; m <= 6; m++) {
						String materia = "MAT-" + carrera.substring(4) + "-" + m;
						int comisiones = 1 + random.nextInt(3);
						for (int c = 1; c <= comisiones; c++) {
							int cupo = 20 + random.nextInt(41);
							int inscriptos = random.nextInt(cupo + 1);
							int requeridos = 1 + random.nextInt(3);
							int asignados = Math.max(0, requeridos - (random.nextInt(5) == 0 ? 1 : 0));
							String turno = TURNOS.get((m + c) % TURNOS.size());
							filas.add(new Object[] {institucion, periodo, carrera, materia, "C" + c, turno,
									cupo, inscriptos, requeridos, asignados});
						}
					}
					if ("2027-1".equals(periodo) && "CAR-ADM".equals(carrera)) {
						// Materia optativa con pocos inscriptos: ejercita la supresion k=5.
						filas.add(new Object[] {institucion, periodo, carrera, "MAT-OPT-DEMO", "C1", "TARDE",
								10, 2, 1, 1});
					}
				}
			}
		}
		jdbc.batchUpdate("""
				INSERT INTO tab_oferta_comision
				    (institucion, periodo, carrera, materia, comision, turno, cupo, inscriptos,
				     docentes_requeridos, docentes_asignados)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT (institucion, periodo, carrera, materia, comision) DO NOTHING""", filas);
	}

	private void sembrarRetencion(Random random, List<String> instituciones) {
		List<Object[]> filas = new ArrayList<>();
		for (String institucion : instituciones) {
			for (String carrera : CARRERAS) {
				for (String cohorte : COHORTES) {
					int ingresantes = "2025-1".equals(cohorte)
							? 40 + random.nextInt(80)
							: 4 + random.nextInt(60);
					for (String periodo : PERIODOS_OBSERVADOS) {
						if (periodo.compareTo(cohorte) <= 0) {
							continue;
						}
						int porcentaje = 50 + random.nextInt(41);
						int retenidos = ingresantes * porcentaje / 100;
						filas.add(new Object[] {institucion, carrera, cohorte, periodo, ingresantes, retenidos});
					}
				}
			}
			// Grupo chico (3 ingresantes): el backend lo suprime sin cifras (k=5).
			filas.add(new Object[] {institucion, CARRERA_PEQUENA, "2026-1", "2027-1", 3, 1});
		}
		jdbc.batchUpdate("""
				INSERT INTO tab_retencion (institucion, carrera, cohorte, periodo, ingresantes, retenidos)
				VALUES (?, ?, ?, ?, ?, ?)
				ON CONFLICT (institucion, carrera, cohorte, periodo) DO NOTHING""", filas);
	}

	private void sembrarDedicaciones(Random random, List<String> instituciones) {
		List<Object[]> filas = new ArrayList<>();
		for (String institucion : instituciones) {
			for (String periodo : PERIODOS) {
				for (int i = 0; i < DEDICACIONES.size(); i++) {
					int cargos = 3 + random.nextInt(70);
					BigDecimal contratadas = BigDecimal.valueOf((long) cargos * HORAS_POR_CARGO.get(i));
					BigDecimal reportadas = contratadas
							.multiply(BigDecimal.valueOf(70 + random.nextInt(41)))
							.divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_EVEN);
					filas.add(new Object[] {institucion, periodo, DEDICACIONES.get(i), cargos,
							contratadas, reportadas});
				}
			}
		}
		jdbc.batchUpdate("""
				INSERT INTO tab_dedicacion (institucion, periodo, dedicacion, cargos, horas_contratadas, horas_reportadas)
				VALUES (?, ?, ?, ?, ?, ?)
				ON CONFLICT (institucion, periodo, dedicacion) DO NOTHING""", filas);
	}
}
