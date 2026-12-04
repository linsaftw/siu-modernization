package ar.linsaftw.demo.interop;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.interop.adaptadores.ConsultaOrigen;
import ar.linsaftw.demo.interop.adaptadores.FuenteSinteticaAdapter;
import ar.linsaftw.demo.interop.adaptadores.RegistroOrigen;
import ar.linsaftw.demo.interop.dominio.FuenteOrigen;
import ar.linsaftw.demo.interop.dominio.TipoRegistro;
import ar.linsaftw.demo.interop.reglas.ReglasCalidad;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class ReglasCalidadTest {

	private static Map<String, String> alumno(String documento, String calidad) {
		return Map.of("documento", documento, "anio_ingreso", "2024", "calidad", calidad);
	}

	@Test
	void alumnoValidoNoTieneMotivo() {
		assertEquals(Optional.empty(), ReglasCalidad.validar(TipoRegistro.ALUMNO, alumno("90000001", "activo"), 2027));
	}

	@Test
	void campoRequeridoFaltanteSeMarca() {
		Map<String, String> sinCalidad = Map.of("documento", "90000001", "anio_ingreso", "2024");
		assertEquals(Optional.of("CAMPO_REQUERIDO_FALTANTE:calidad"),
				ReglasCalidad.validar(TipoRegistro.ALUMNO, sinCalidad, 2027));
	}

	@Test
	void formatoYRangoSeValidan() {
		assertEquals(Optional.of("FORMATO_INVALIDO:documento"),
				ReglasCalidad.validar(TipoRegistro.ALUMNO, alumno("1234", "activo"), 2027));
		assertEquals(Optional.of("FORMATO_INVALIDO:calidad"),
				ReglasCalidad.validar(TipoRegistro.ALUMNO, alumno("90000001", "Activo!"), 2027));

		Map<String, String> actividad = Map.of("documento", "90000001", "codigo_oferta", "OF-0001",
				"tipo_actividad", "FINAL", "resultado", "APROBADO", "fecha", "2027-05-01", "nota", "7,5");
		assertEquals(Optional.of("FORMATO_INVALIDO:nota"), ReglasCalidad.validar(TipoRegistro.ACTIVIDAD, actividad, 2027));

		Map<String, String> notaAlta = Map.of("documento", "90000001", "codigo_oferta", "OF-0001",
				"tipo_actividad", "FINAL", "resultado", "APROBADO", "fecha", "2027-05-01", "nota", "10.01");
		assertEquals(Optional.of("VALOR_FUERA_DE_RANGO:nota"), ReglasCalidad.validar(TipoRegistro.ACTIVIDAD, notaAlta, 2027));

		Map<String, String> fechaAnterior = Map.of("documento", "90000001", "codigo_oferta", "OF-0001",
				"tipo_actividad", "FINAL", "resultado", "APROBADO", "fecha", "2025-05-01", "nota", "7.00");
		assertEquals(Optional.of("VALOR_FUERA_DE_RANGO:fecha"), ReglasCalidad.validar(TipoRegistro.ACTIVIDAD, fechaAnterior, 2027));
	}

	@Test
	void claveCanonicaNormalizaDocumentoYDependeDeInstitucion() {
		Map<String, String> a = Map.of("documento", "90.000.001", "anio_ingreso", "2024", "calidad", "activo");
		Map<String, String> b = Map.of("documento", " 90000001 ", "anio_ingreso", "2020", "calidad", "pasivo");
		assertEquals(ReglasCalidad.claveCanonica(TipoRegistro.ALUMNO, "0101", 2027, a),
				ReglasCalidad.claveCanonica(TipoRegistro.ALUMNO, "0101", 2027, b));
		assertNotEquals(ReglasCalidad.claveCanonica(TipoRegistro.ALUMNO, "0101", 2027, a),
				ReglasCalidad.claveCanonica(TipoRegistro.ALUMNO, "0102", 2027, a));
	}

	@Test
	void huellaDeRegistroCambiaConElContenido() {
		String h1 = ReglasCalidad.hashRegistro(TipoRegistro.ALUMNO, alumno("90000001", "activo"));
		String h2 = ReglasCalidad.hashRegistro(TipoRegistro.ALUMNO, alumno("90000001", "pasivo"));
		assertEquals(64, h1.length());
		assertNotEquals(h1, h2);
		assertEquals(h1, ReglasCalidad.hashRegistro(TipoRegistro.ALUMNO, alumno("90000001", "activo")));
	}

	@Test
	void fuentesSoloAdmitenSusTipos() {
		assertTrue(FuenteOrigen.MAPUCHE.admite(TipoRegistro.CARGO));
		assertFalse(FuenteOrigen.MAPUCHE.admite(TipoRegistro.ALUMNO));
		assertFalse(FuenteOrigen.KOLLA.admite(TipoRegistro.ACTIVIDAD));
	}

	@Test
	void adaptadorSinteticoEsDeterministicoYNumeraLineas() {
		FuenteSinteticaAdapter adaptador = new FuenteSinteticaAdapter(FuenteOrigen.GUARANI);
		ConsultaOrigen consulta = new ConsultaOrigen("0101", 2027, 120, 2027L);
		List<RegistroOrigen> primera = adaptador.leer(consulta);
		List<RegistroOrigen> segunda = adaptador.leer(consulta);
		assertEquals(primera, segunda);
		assertEquals(120, primera.size());
		assertEquals(1, primera.getFirst().linea());
		assertEquals(120, primera.getLast().linea());
	}
}
