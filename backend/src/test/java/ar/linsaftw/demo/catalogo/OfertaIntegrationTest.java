package ar.linsaftw.demo.catalogo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ar.linsaftw.demo.catalogo.CatalogoDtos.ComisionDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearComisionRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearCarreraRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearMateriaRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearPeriodoRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearPlanRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.PeriodoDto;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;

@Import(CatalogoTestDatabase.class)
@SpringBootTest(properties = "catalogo.seed.enabled=false")
class OfertaIntegrationTest {

	@Autowired
	private OfertaService oferta;

	@Autowired
	private CurriculaService curriculas;

	private static String sufijo() {
		return String.valueOf(ThreadLocalRandom.current().nextLong(100_000_000L, 999_999_999L));
	}

	/** Crea carrera, plan y una materia del cuatrimestre indicado; devuelve el id de la materia. */
	private long materia(Tipos.Cuatrimestre cuatri) {
		String s = sufijo();
		long carrera = curriculas.crearCarrera(new CrearCarreraRequest("O" + s, "Carrera oferta", "Titulo", 2)).id();
		long plan = curriculas.crearPlan(carrera, new CrearPlanRequest("P" + s, "Plan oferta", LocalDate.of(2027, 1, 1),
				Tipos.EstadoPlan.VIGENTE, 100)).id();
		return curriculas.crearMateria(plan, new CrearMateriaRequest("M" + s, "Materia", 1, cuatri,
				Tipos.TipoMateria.OBLIGATORIA, 64)).id();
	}

	private PeriodoDto periodo(Tipos.Cuatrimestre cuatri) {
		String s = sufijo();
		return oferta.crearPeriodo(new CrearPeriodoRequest("T" + s, 2027, cuatri,
				LocalDate.of(2027, 2, 1), LocalDate.of(2027, 2, 20), LocalDate.of(2027, 3, 1),
				LocalDate.of(2027, 6, 30), LocalDate.of(2027, 7, 31)));
	}

	private static CrearComisionRequest comision(String codigo, int cupo) {
		return new CrearComisionRequest(codigo, Tipos.Turno.MANANA, "Sede Central Demo", List.of("LU", "MI"),
				LocalTime.of(8, 0), LocalTime.of(10, 30), "Docente sintetico 99", cupo);
	}

	@Test
	void rechazaPeriodoConFechasInvertidas() {
		assertThatThrownBy(() -> oferta.crearPeriodo(new CrearPeriodoRequest("INV" + sufijo(), 2027,
				Tipos.Cuatrimestre.C1, LocalDate.of(2027, 3, 1), LocalDate.of(2027, 2, 1),
				LocalDate.of(2027, 3, 8), LocalDate.of(2027, 6, 30), LocalDate.of(2027, 7, 31))))
				.isInstanceOfSatisfying(CatalogoException.class,
						e -> assertThat(e.getEstado()).isEqualTo(HttpStatus.BAD_REQUEST));
	}

	@Test
	void validaComisionContraCuatrimestreHorasYDias() {
		long materiaC1 = materia(Tipos.Cuatrimestre.C1);
		PeriodoDto c2 = periodo(Tipos.Cuatrimestre.C2);
		assertThatThrownBy(() -> oferta.crearComision(materiaC1, c2.id(), comision("A", 10)))
				.isInstanceOfSatisfying(CatalogoException.class,
						e -> assertThat(e.getEstado()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT));

		PeriodoDto c1 = periodo(Tipos.Cuatrimestre.C1);
		assertThatThrownBy(() -> oferta.crearComision(materiaC1, c1.id(), new CrearComisionRequest("A",
				Tipos.Turno.TARDE, "Sede", List.of("LU"), LocalTime.of(10, 0), LocalTime.of(10, 0), "Doc", 5)))
				.isInstanceOfSatisfying(CatalogoException.class,
						e -> assertThat(e.getEstado()).isEqualTo(HttpStatus.BAD_REQUEST));
		assertThatThrownBy(() -> oferta.crearComision(materiaC1, c1.id(), new CrearComisionRequest("A",
				Tipos.Turno.TARDE, "Sede", List.of("XX"), LocalTime.of(8, 0), LocalTime.of(9, 0), "Doc", 5)))
				.isInstanceOfSatisfying(CatalogoException.class,
						e -> assertThat(e.getEstado()).isEqualTo(HttpStatus.BAD_REQUEST));

		ComisionDto ok = oferta.crearComision(materiaC1, c1.id(), comision("A", 10));
		assertThat(ok.cupoDisponible()).isEqualTo(10);
		assertThat(ok.dias()).containsExactly("LU", "MI");
	}

	@Test
	void reservaYLiberaSinSobrepasarCupoNiBajarDeCero() {
		long materiaId = materia(Tipos.Cuatrimestre.C1);
		long periodoId = periodo(Tipos.Cuatrimestre.C1).id();
		long comisionId = oferta.crearComision(materiaId, periodoId, comision("A", 2)).id();

		assertThat(oferta.reservarCupo(comisionId).cupoDisponible()).isEqualTo(1);
		assertThat(oferta.reservarCupo(comisionId).cupoDisponible()).isEqualTo(0);
		assertThatThrownBy(() -> oferta.reservarCupo(comisionId))
				.isInstanceOfSatisfying(CatalogoException.class,
						e -> assertThat(e.getEstado()).isEqualTo(HttpStatus.CONFLICT));

		assertThat(oferta.liberarCupo(comisionId).cupoDisponible()).isEqualTo(1);
		assertThat(oferta.liberarCupo(comisionId).cupoDisponible()).isEqualTo(2);
		assertThatThrownBy(() -> oferta.liberarCupo(comisionId))
				.isInstanceOfSatisfying(CatalogoException.class,
						e -> assertThat(e.getEstado()).isEqualTo(HttpStatus.CONFLICT));
		assertThat(oferta.obtenerComision(comisionId).cupoOcupado()).isZero();
	}

	/** G03 en el catalogo: 60 peticiones simultaneas por el cupo de 5 sobre PostgreSQL real. */
	@Test
	void concurrenciaNoSobrevendeCupos() throws Exception {
		long materiaId = materia(Tipos.Cuatrimestre.C1);
		long periodoId = periodo(Tipos.Cuatrimestre.C1).id();
		long comisionId = oferta.crearComision(materiaId, periodoId, comision("A", 5)).id();

		int peticiones = 60;
		ExecutorService pool = Executors.newFixedThreadPool(20);
		CountDownLatch salida = new CountDownLatch(1);
		AtomicInteger ganadas = new AtomicInteger();
		AtomicInteger rechazadas = new AtomicInteger();
		List<Future<?>> futuros = new ArrayList<>();
		for (int i = 0; i < peticiones; i++) {
			futuros.add(pool.submit(() -> {
				salida.await();
				try {
					oferta.reservarCupo(comisionId);
					ganadas.incrementAndGet();
				} catch (CatalogoException e) {
					rechazadas.incrementAndGet();
				}
				return null;
			}));
		}
		salida.countDown();
		for (Future<?> f : futuros) {
			f.get();
		}
		pool.shutdown();

		assertThat(ganadas.get()).isEqualTo(5);
		assertThat(rechazadas.get()).isEqualTo(peticiones - 5);
		ComisionDto estadoFinal = oferta.obtenerComision(comisionId);
		assertThat(estadoFinal.cupoOcupado()).isEqualTo(5);
		assertThat(estadoFinal.cupoDisponible()).isZero();
	}
}
