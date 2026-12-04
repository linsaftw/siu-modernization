package ar.linsaftw.demo.catalogo;

import static org.assertj.core.api.Assertions.assertThat;

import ar.linsaftw.demo.catalogo.CatalogoDtos.CarreraDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.ComisionDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.EvaluarCursadaRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.MateriaDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.PeriodoDto;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/** Carga el fixture demo semilla 2027 sobre PostgreSQL real y comprueba recuentos y reglas. */
@Import(CatalogoTestDatabase.class)
@SpringBootTest(properties = "catalogo.seed.enabled=true")
class SeedDemoIntegrationTest {

	@Autowired
	private CurriculaService curriculas;

	@Autowired
	private OfertaService oferta;

	@Autowired
	private CatalogoSeeder seeder;

	/** 1C: TDS 4 materias y LCD 6 (incluye anual) => 10 x 2 comisiones; 2C: TDS 5 y LCD 2 => 7 x 2. */
	private static final int COMISIONES_1C = 20;
	private static final int COMISIONES_2C = 14;

	@Test
	void cargaRecuentosEsperadosEIdempotente() throws Exception {
		List<CarreraDto> carreras = curriculas.listarCarreras();
		assertThat(carreras).extracting(CarreraDto::codigo).containsExactly("LCD", "TDS");

		List<MateriaDto> materias = curriculas.listarMaterias(
				curriculas.listarPlanes(carreras.get(1).id()).get(0).id());
		assertThat(materias).hasSize(9);

		List<PeriodoDto> periodos = oferta.listarPeriodos();
		assertThat(periodos).hasSize(2);
		int total1C = oferta.listarComisiones(periodos.get(0).id(), null).size();
		int total2C = oferta.listarComisiones(periodos.get(1).id(), null).size();
		assertThat(total1C).isEqualTo(COMISIONES_1C);
		assertThat(total2C).isEqualTo(COMISIONES_2C);
		for (ComisionDto c : oferta.listarComisiones(periodos.get(0).id(), null)) {
			assertThat(c.cupoTotal()).isBetween(20, 40);
			assertThat(c.cupoOcupado()).isZero();
		}

		// Segunda carga: no debe duplicar nada.
		seeder.run(new DefaultApplicationArguments(new String[0]));
		assertThat(curriculas.listarCarreras()).hasSize(2);
		assertThat(oferta.listarComisiones(periodos.get(0).id(), null)).hasSize(COMISIONES_1C);
		assertThat(oferta.listarComisiones(periodos.get(1).id(), null)).hasSize(COMISIONES_2C);
	}

	@Test
	void correlativasDelFixtureSeEvaluanComoEnLaRegla() {
		CarreraDto tds = curriculas.listarCarreras().stream().filter(c -> c.codigo().equals("TDS")).findFirst()
				.orElseThrow();
		long planId = curriculas.listarPlanes(tds.id()).get(0).id();
		List<MateriaDto> materias = curriculas.listarMaterias(planId);
		long tds04 = idDe(materias, "TDS-04");
		long tds05 = idDe(materias, "TDS-05");
		long tds06 = idDe(materias, "TDS-06");

		// TDS-06 exige TDS-04 aprobada y TDS-05 regular o aprobada.
		assertThat(curriculas.evaluarCursada(planId, new EvaluarCursadaRequest(tds06, List.of(tds05),
				List.of(tds04))).puedeCursar()).isTrue();
		assertThat(curriculas.evaluarCursada(planId, new EvaluarCursadaRequest(tds06, List.of(tds04, tds05),
				List.of())).puedeCursar()).isFalse();
	}

	private static long idDe(List<MateriaDto> materias, String codigo) {
		return materias.stream().filter(m -> m.codigo().equals(codigo)).findFirst().orElseThrow().id();
	}
}
