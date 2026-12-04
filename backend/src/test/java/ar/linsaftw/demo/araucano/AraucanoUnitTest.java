package ar.linsaftw.demo.araucano;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

/** Pruebas sin base de datos: periodo, gate de layout, reglas de validacion y render. */
class AraucanoUnitTest {

	@Test
	void periodoVaDeAbrilAMarzoDelAnioSiguiente() {
		AraucanoPeriodo p = AraucanoPeriodo.de(2018);
		Assertions.assertEquals(LocalDate.of(2018, 4, 1), p.inicio());
		Assertions.assertEquals(LocalDate.of(2019, 3, 31), p.fin());
	}

	@Test
	void periodoFueraDeRangoFalla() {
		AraucanoException e = Assertions.assertThrows(AraucanoException.class, () -> AraucanoPeriodo.de(1700));
		Assertions.assertEquals("ARAU-400-PERIODO", e.respuesta().codigo());
		Assertions.assertEquals(HttpStatus.BAD_REQUEST, e.estado());
	}

	@Test
	void sinLayoutVerificadoNoSeExporta() {
		AraucanoException e = Assertions.assertThrows(AraucanoException.class,
				() -> AraucanoExportService.exigirLayout(false));
		Assertions.assertEquals("ARAU-409-LAYOUT-NO-VERIFICADO", e.respuesta().codigo());
		Assertions.assertEquals(HttpStatus.CONFLICT, e.estado());
		Assertions.assertFalse(e.respuesta().accion().isBlank());
		Assertions.assertDoesNotThrow(() -> AraucanoExportService.exigirLayout(true));
	}

	@Test
	void codificacionDesconocidaSeRechaza() {
		AraucanoException e = Assertions.assertThrows(AraucanoException.class,
				() -> AraucanoExportService.codificacion("EBCDIC-XYZ"));
		Assertions.assertEquals("ARAU-400-CODIFICACION", e.respuesta().codigo());
		Assertions.assertEquals(StandardCharsets.UTF_8, AraucanoExportService.codificacion(null));
	}

	@Test
	void archivoNoSoportadoSeRechaza() {
		AraucanoException e = Assertions.assertThrows(AraucanoException.class, () -> ArchivoAraucano.de(7));
		Assertions.assertEquals("ARAU-400-ARCHIVO", e.respuesta().codigo());
	}

	@Test
	void validacionMarcaCatalogoInexistenteYSeparadorEnElValor() {
		AraucanoPeriodo p = AraucanoPeriodo.de(2027);
		FuenteRegistro mala = FuenteRegistro.oferta("ALU-000001", "NOEXISTE", 2026, null, "INGRESO_DIRECTO",
				"UASIN01", "UASIN01", null);
		List<AraucanoException.Detalle> errores = AraucanoExportService.validar(p, ArchivoAraucano.OFERTA,
				List.of(mala), Set.of("UASIN01"), Set.of("TSLIC01"));
		Assertions.assertTrue(errores.stream().anyMatch(d -> "codigo_titulo".equals(d.campo())
				&& "CATALOGO_INEXISTENTE".equals(d.codigo()) && !d.accion().isBlank()));

		FuenteRegistro conSeparador = FuenteRegistro.actividad("ALU-000002", 1, "PROMOCION",
				LocalDate.of(2027, 5, 1), "A|B");
		List<AraucanoException.Detalle> sep = AraucanoExportService.validar(p, ArchivoAraucano.ACTIVIDADES,
				List.of(conSeparador), Set.of(), Set.of());
		Assertions.assertTrue(sep.stream().anyMatch(d -> "CAMPO_CON_SEPARADOR".equals(d.codigo())
				&& "codigo_actividad".equals(d.campo())));
	}

	@Test
	void fechaFueraDePeriodoSeMarca() {
		AraucanoPeriodo p = AraucanoPeriodo.de(2027);
		FuenteRegistro r = FuenteRegistro.actividad("ALU-000003", 1, "EXAMEN_APROBADO",
				LocalDate.of(2027, 3, 31), "AC1");
		List<AraucanoException.Detalle> errores = AraucanoExportService.validar(p, ArchivoAraucano.ACTIVIDADES,
				List.of(r), Set.of(), Set.of());
		Assertions.assertEquals(1, errores.size());
		Assertions.assertEquals("FECHA_FUERA_DE_PERIODO", errores.get(0).codigo());
	}

	@Test
	void codificacionIso88591RechazaCaracteresFueraDeSuRepertorio() {
		List<AraucanoException.Detalle> errs = new java.util.ArrayList<>();
		FuenteRegistro r = FuenteRegistro.actividad("ALU-000004", 1, "PROMOCION", LocalDate.of(2027, 5, 1),
				"ÑANDÚ✓");
		byte[] bytes = AraucanoExportService.codificar(ArchivoAraucano.ACTIVIDADES, List.of(r),
				java.nio.charset.Charset.forName("ISO-8859-1"), errs);
		Assertions.assertNotNull(bytes);
		Assertions.assertTrue(errs.stream().anyMatch(d -> "CARACTER_NO_CODIFICABLE".equals(d.codigo())
				&& "codigo_actividad".equals(d.campo())));
	}

	@Test
	void sintesisDeterministaMismoResultadoEnCadaCorrida() {
		List<FuenteRegistro> a = AraucanoFuenteSintetica.generar(AraucanoPeriodo.de(2029));
		List<FuenteRegistro> b = AraucanoFuenteSintetica.generar(AraucanoPeriodo.de(2029));
		Assertions.assertEquals(a, b);
		Assertions.assertFalse(a.isEmpty());
	}
}
