package ar.linsaftw.demo.tablero;

import ar.linsaftw.demo.tablero.TableroDtos.Crudo;
import ar.linsaftw.demo.tablero.TableroDtos.Fila;
import ar.linsaftw.demo.tablero.TableroDtos.Respuesta;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Pruebas unitarias puras de supresion, parametros, ratios y CSV. */
class TableroUnitTest {

	@Test
	void grupoConMenosDeKPersonasNoPublicaMetricas() {
		Map<String, Object> dims = new LinkedHashMap<>();
		dims.put("materia", "MAT-X");
		Map<String, Object> metricas = new LinkedHashMap<>();
		metricas.put("inscriptos", 4L);
		metricas.put("ocupacion", new BigDecimal("0.5000"));

		Fila fila = Supresion.aplicar(new Crudo(dims, 4, metricas), 5, List.of("inscriptos", "ocupacion"));

		assertThat(fila.suprimido()).isTrue();
		assertThat(fila.dimensiones()).containsEntry("materia", "MAT-X");
		assertThat(fila.metricas()).containsOnlyKeys("inscriptos", "ocupacion");
		assertThat(fila.metricas().values()).containsOnlyNulls();
	}

	@Test
	void grupoEnElUmbralSePublica() {
		Map<String, Object> metricas = new LinkedHashMap<>();
		metricas.put("inscriptos", 5L);

		Fila fila = Supresion.aplicar(new Crudo(Map.of("materia", "MAT-Y"), 5, metricas), 5, List.of("inscriptos"));

		assertThat(fila.suprimido()).isFalse();
		assertThat(fila.metricas()).containsEntry("inscriptos", 5L);
	}

	@Test
	void kNoPuedeBajarDeCinco() {
		assertThatThrownBy(() -> new TableroProperties(4, false))
				.isInstanceOf(IllegalArgumentException.class);
		assertThat(new TableroProperties(null, false).k()).isEqualTo(5);
		assertThat(new TableroProperties(9, false).k()).isEqualTo(9);
	}

	@Test
	void ratioNuloConDenominadorCeroYCuatroDecimales() {
		assertThat(TableroService.ratio(BigDecimal.ONE, BigDecimal.ZERO)).isNull();
		assertThat(TableroService.ratio(BigDecimal.ONE, new BigDecimal("3")))
				.isEqualByComparingTo("0.3333")
				.satisfies(r -> assertThat(r.scale()).isEqualTo(4));
	}

	@Test
	void csvEscapaComasComillasYNeutralizaFormulas() {
		Map<String, Object> dims = new LinkedHashMap<>();
		dims.put("materia", "=HYPERLINK(\"x\",\"y\")");
		Map<String, Object> metricas = new LinkedHashMap<>();
		metricas.put("ocupacion", new BigDecimal("0.5000"));
		Map<String, Object> nulas = new LinkedHashMap<>();
		nulas.put("ocupacion", null);
		Respuesta respuesta = new Respuesta("oferta", "INST", "2027-1", 5,
				List.of("materia"), List.of("ocupacion"),
				List.of(new Fila(dims, metricas, false), new Fila(Map.of("materia", "A,B"), nulas, true)));

		String csv = TableroCsv.generar(respuesta);

		assertThat(csv).startsWith("materia,ocupacion,suprimido\r\n");
		assertThat(csv).contains("\"'=HYPERLINK(\"\"x\"\",\"\"y\"\")\",0.5000,false\r\n");
		assertThat(csv).contains("\"A,B\",,true\r\n");
	}
}
