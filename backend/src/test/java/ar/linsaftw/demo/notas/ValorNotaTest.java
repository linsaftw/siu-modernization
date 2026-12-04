package ar.linsaftw.demo.notas;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ValorNotaTest {

	private static EscalaNota escala(int decimales) {
		return new EscalaNota(UUID.randomUUID(), UUID.randomUUID(), "Numerica", new BigDecimal("0"),
				new BigDecimal("10"), decimales, new BigDecimal("4"), Instant.EPOCH);
	}

	@Test
	void aceptaComaYPuntoComoSeparadorDecimal() {
		EscalaNota e = escala(2);
		assertEquals(0, new BigDecimal("7.50").compareTo(ValorNota.parsear("7,5", e)));
		assertEquals(0, new BigDecimal("7.50").compareTo(ValorNota.parsear("7.50", e)));
		assertEquals(0, new BigDecimal("10.00").compareTo(ValorNota.parsear(" 10 ", e)));
	}

	@Test
	void devuelveSiempreLosDecimalesDeLaEscala() {
		assertEquals("7.0", ValorNota.parsear("7", escala(1)).toPlainString());
		assertEquals("7.00", ValorNota.parsear("7", escala(2)).toPlainString());
		assertEquals("0", ValorNota.parsear("0", escala(0)).toPlainString());
	}

	@ParameterizedTest
	@ValueSource(strings = {"7.55", "7,55"})
	void rechazaMasDecimalesQueLaEscala(String crudo) {
		NotasException error = assertThrows(NotasException.class, () -> ValorNota.parsear(crudo, escala(1)));
		assertEquals("NOTA_DECIMALES", error.getCodigo());
	}

	@ParameterizedTest
	@ValueSource(strings = {"11", "10,01", "-1", "-0,5"})
	void rechazaFueraDeRangoONegativos(String crudo) {
		NotasException error = assertThrows(NotasException.class, () -> ValorNota.parsear(crudo, escala(2)));
		assertEquals(crudo.startsWith("-") ? "NOTA_FORMATO" : "NOTA_FUERA_DE_RANGO", error.getCodigo());
	}

	@ParameterizedTest
	@ValueSource(strings = {"1.000,5", "1e1", "abc", "7,", ",5", "7;5", "1,2,3"})
	void rechazaFormatosAmbiguosOCientificos(String crudo) {
		NotasException error = assertThrows(NotasException.class, () -> ValorNota.parsear(crudo, escala(2)));
		assertEquals("NOTA_FORMATO", error.getCodigo());
	}

	@Test
	void rechazaVacio() {
		assertEquals("NOTA_VACIA",
				assertThrows(NotasException.class, () -> ValorNota.parsear(null, escala(1))).getCodigo());
		assertEquals("NOTA_VACIA",
				assertThrows(NotasException.class, () -> ValorNota.parsear("   ", escala(1))).getCodigo());
	}

	@Test
	void formateaConComaOPunto() {
		assertEquals("7,5", ValorNota.formatear(new BigDecimal("7.5"), 1, true));
		assertEquals("7.50", ValorNota.formatear(new BigDecimal("7.5"), 2, false));
		assertEquals("10,0", ValorNota.formatear(new BigDecimal("10"), 1, true));
	}
}
