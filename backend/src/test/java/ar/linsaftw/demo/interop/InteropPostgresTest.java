package ar.linsaftw.demo.interop;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ar.linsaftw.demo.interop.adaptadores.ConsultaOrigen;
import ar.linsaftw.demo.interop.adaptadores.RegistroOrigen;
import ar.linsaftw.demo.interop.dominio.FuenteOrigen;
import ar.linsaftw.demo.interop.dominio.TipoRegistro;
import ar.linsaftw.demo.interop.servicio.IngestaService;
import ar.linsaftw.demo.interop.servicio.IngestaService.LoteResumen;
import ar.linsaftw.demo.interop.servicio.IngestaService.ResultadoLote;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/** Pipeline de ingesta contra PostgreSQL 17 real (Testcontainers), sin H2. Datos sinteticos. */
@Testcontainers
@SpringBootTest
class InteropPostgresTest {

	@Container
	@ServiceConnection
	static PostgreSQLContainer postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	@Autowired
	IngestaService ingesta;

	@Autowired
	JdbcTemplate jdbc;

	private static Map<String, String> alumno(String documento, String calidad) {
		return Map.of("documento", documento, "anio_ingreso", "2024", "calidad", calidad);
	}

	private static RegistroOrigen araucano(int linea, Map<String, String> campos) {
		return new RegistroOrigen(FuenteOrigen.ARAUCANO, TipoRegistro.ALUMNO, linea, campos);
	}

	@Test
	void sinteticoTodosLosRegistrosTerminanEnUnEstado() {
		ResultadoLote r = ingesta.ingerirSintetico(FuenteOrigen.GUARANI,
				new ConsultaOrigen("0111", 2027, 200, 2027L));
		LoteResumen l = r.lote();
		assertEquals(false, r.yaRecibido());
		assertEquals(200, l.totalRegistros());
		assertEquals(200, l.aceptados() + l.duplicados() + l.quarantine());
		assertTrue(l.duplicados() > 0, "el generador produce duplicados exactos");
		assertTrue(l.quarantine() > 0, "el generador produce registros con defectos");
	}

	@Test
	void mismoContenidoEsIdempotente() {
		ConsultaOrigen consulta = new ConsultaOrigen("0112", 2027, 80, 2027L);
		ResultadoLote primera = ingesta.ingerirSintetico(FuenteOrigen.KOLLA, consulta);
		ResultadoLote segunda = ingesta.ingerirSintetico(FuenteOrigen.KOLLA, consulta);
		assertEquals(primera.lote().id(), segunda.lote().id());
		assertTrue(segunda.yaRecibido());
		Long lotes = jdbc.queryForObject(
				"SELECT count(*) FROM interop_lote WHERE fuente = 'KOLLA' AND institucion = '0112'", Long.class);
		assertEquals(1L, lotes);
	}

	@Test
	void conflictoDeduplicacionYDuplicadoExactoQuedanEnCuarentenaOLinaje() {
		List<RegistroOrigen> registros = List.of(
				araucano(1, alumno("90123456", "activo")),
				araucano(2, alumno("90123456", "pasivo")),
				araucano(3, alumno("90123456", "activo")));
		ResultadoLote r = ingesta.ingerir(FuenteOrigen.ARAUCANO, "0121", 2027, true, registros);
		LoteResumen l = r.lote();
		assertEquals(1, l.aceptados());
		assertEquals(1, l.quarantine());
		assertEquals(1, l.duplicados());

		List<IngestaService.RegistroCuarentena> cuarentena = ingesta.cuarentena(l.id());
		assertEquals(1, cuarentena.size());
		assertTrue(cuarentena.getFirst().motivo().startsWith("CONFLICTO_DEDUP"));

		Long entidadId = jdbc.queryForObject(
				"SELECT entidad_id FROM interop_registro WHERE lote_id = ? AND linea = 1", Long.class, l.id());
		var entidad = ingesta.leerEntidad(entidadId);
		assertEquals(2, entidad.linaje().size(), "ORIGEN del registro 1 y DUPLICADO_MISMO_HASH del registro 3");
	}

	@Test
	void reprocesoDeCuarentenaEsIdempotenteSinCambioDeReglas() {
		List<RegistroOrigen> registros = List.of(
				araucano(1, alumno("90200001", "activo")),
				araucano(2, alumno("90200001", "pasivo")));
		LoteResumen antes = ingesta.ingerir(FuenteOrigen.ARAUCANO, "0122", 2027, true, registros).lote();
		assertEquals(1, antes.quarantine());

		var primero = ingesta.reprocesar(antes.id());
		var segundo = ingesta.reprocesar(antes.id());
		assertEquals(1, primero.registrosReprocesados());
		assertEquals(1, segundo.lote().quarantine());
		assertEquals(primero.lote().aceptados(), segundo.lote().aceptados());
		assertEquals(primero.lote().duplicados(), segundo.lote().duplicados());
		assertEquals(antes.reprocesos() + 2, segundo.lote().reprocesos());
	}

	@Test
	void loteConTipoNoAdmitidoOLineaRepetidaSeRechaza() {
		assertThrows(IllegalArgumentException.class, () -> ingesta.ingerir(FuenteOrigen.MAPUCHE, "0131", 2027, true,
				List.of(new RegistroOrigen(FuenteOrigen.MAPUCHE, TipoRegistro.ALUMNO, 1, alumno("90000002", "activo")))));
		assertThrows(IllegalArgumentException.class, () -> ingesta.ingerir(FuenteOrigen.ARAUCANO, "0131", 2027, true,
				List.of(araucano(1, alumno("90000003", "activo")), araucano(1, alumno("90000004", "activo")))));
	}

	@Test
	void ingestasConcurrentesDelMismoLoteCreanUnaSolaVez() throws Exception {
		List<RegistroOrigen> registros = new ArrayList<>();
		for (int i = 1; i <= 20; i++) {
			registros.add(araucano(i, alumno(String.format("9050%04d", i), "activo")));
		}
		ExecutorService pool = Executors.newFixedThreadPool(8);
		try {
			List<Future<ResultadoLote>> futuros = new ArrayList<>();
			for (int i = 0; i < 8; i++) {
				Callable<ResultadoLote> tarea = () -> ingesta.ingerir(FuenteOrigen.ARAUCANO, "0141", 2027, true, registros);
				futuros.add(pool.submit(tarea));
			}
			Set<Long> ids = new HashSet<>();
			int nuevos = 0;
			for (Future<ResultadoLote> f : futuros) {
				ResultadoLote r = f.get();
				ids.add(r.lote().id());
				if (!r.yaRecibido()) {
					nuevos++;
				}
			}
			assertEquals(1, ids.size());
			assertEquals(1, nuevos);
		} finally {
			pool.shutdown();
		}
	}
}
