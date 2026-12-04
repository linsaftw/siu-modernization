package ar.linsaftw.demo.notas;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class ExportadorCsvTest {

	@Test
	void neutralizaFormulasConApostrofeYCitaLasComillas() {
		String csv = ExportadorCsv.generar(List.of("inscripcion_id", "valor"),
				List.of(List.of("=HYPERLINK(\"http://evil.example\")", "7,5")), true);
		assertEquals("inscripcion_id;valor\r\n\"'=HYPERLINK(\"\"http://evil.example\"\")\";7,5\r\n", csv);
	}

	@Test
	void cubreTodosLosPrefijosPeligrosos() {
		for (String prefijo : List.of("+1", "-1", "@SUM(A1)", "\tX", "\rX")) {
			assertEquals("'" + prefijo, ExportadorCsv.escaparFormula(prefijo));
		}
		assertEquals("7,50", ExportadorCsv.escaparFormula("7,50"));
		assertEquals("", ExportadorCsv.escaparFormula(""));
	}

	@Test
	void usaComaComoSeparadorSinComillasInnecesarias() {
		String csv = ExportadorCsv.generar(List.of("a", "b"), List.of(List.of("INS-1", "7.50")), false);
		assertEquals("a,b\r\nINS-1,7.50\r\n", csv);
	}

	@Test
	void citaCeldasConSeparadorYSaltosDeLinea() {
		assertEquals("\"x;y\"", ExportadorCsv.celda("x;y", ';'));
		assertEquals("\"x\ny\"", ExportadorCsv.celda("x\ny", ','));
	}
}
