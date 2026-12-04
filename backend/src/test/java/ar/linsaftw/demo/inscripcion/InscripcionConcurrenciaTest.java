package ar.linsaftw.demo.inscripcion;

import static org.assertj.core.api.Assertions.assertThat;

import ar.linsaftw.demo.inscripcion.InscripcionService.Resultado;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** G03: cupos concurrentes sobre PostgreSQL real, sin sobreventa y con lista de espera ordenada. */
class InscripcionConcurrenciaTest extends InscripcionPruebaBase {

	private static final int PETICIONES = 100;

	@Autowired
	private InscripcionService servicio;

	@Test
	void cienPeticionesSobreUltimoCupoNuncaSobrevenden() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-ULT", 50, 49, null);
		sembrarInscriptos(inst, "OF-ULT", 49);

		List<Resultado> resultados = concurrente(PETICIONES, i -> {
			String alumno = String.format("SYN-A%03d", i);
			return servicio.inscribir(alumno(inst, alumno), "OF-ULT", "clave-" + alumno);
		});

		long confirmadas = resultados.stream().filter(r -> "CONFIRMADA".equals(r.estado())).count();
		long enEspera = resultados.stream().filter(r -> "EN_ESPERA".equals(r.estado())).count();
		assertThat(confirmadas).isEqualTo(1);
		assertThat(enEspera).isEqualTo(PETICIONES - 1);
		assertThat(cupoOcupado(inst, "OF-ULT")).isEqualTo(50);
		assertThat(contar("SELECT count(*) FROM inscripcion_solicitud WHERE institucion_id = :inst AND estado = 'CONFIRMADA'",
				inst)).isEqualTo(50);
		List<Integer> posiciones = resultados.stream()
			.map(Resultado::posicionEspera)
			.filter(Objects::nonNull)
			.toList();
		assertThat(posiciones).doesNotHaveDuplicates()
			.containsExactlyInAnyOrderElementsOf(IntStream.rangeClosed(1, PETICIONES - 1).boxed().toList());
	}

	@Test
	void cienHilosConLaMismaClaveDevuelvenUnaSolaSolicitud() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-REP", 10, 0, null);

		List<Resultado> resultados = concurrente(PETICIONES,
				i -> servicio.inscribir(alumno(inst, "SYN-R001"), "OF-REP", "clave-unica-repetida"));

		assertThat(resultados).allSatisfy(r -> {
			assertThat(r.estado()).isEqualTo("CONFIRMADA");
			assertThat(r.solicitudId()).isEqualTo(resultados.getFirst().solicitudId());
		});
		assertThat(resultados.stream().filter(r -> !r.reproducido()).count()).isEqualTo(1);
		assertThat(contar("SELECT count(*) FROM inscripcion_solicitud WHERE institucion_id = :inst", inst))
			.isEqualTo(1);
		assertThat(cupoOcupado(inst, "OF-REP")).isEqualTo(1);
	}

	@Test
	void liberarCupoPromueveAlPrimeroDeLaListaSinTocarElContador() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-PROM", 1, 0, null);
		servicio.inscribir(alumno(inst, "SYN-P1"), "OF-PROM", "k-p1");
		List<Resultado> espera = concurrente(20, i -> servicio.inscribir(alumno(inst, "SYN-E" + i), "OF-PROM",
				"k-e" + i));
		assertThat(espera).allMatch(r -> "EN_ESPERA".equals(r.estado()));

		var primera = servicio.historial(alumno(inst, "SYN-P1"), 0, 10).getFirst();
		servicio.cancelar(alumno(inst, "SYN-P1"), primera.id());

		assertThat(cupoOcupado(inst, "OF-PROM")).isEqualTo(1);
		assertThat(contar("""
				SELECT count(*) FROM inscripcion_solicitud
				WHERE institucion_id = :inst AND origen = 'PROMOCION' AND estado = 'CONFIRMADA'""", inst))
			.isEqualTo(1);
		assertThat(contar("""
				SELECT count(*) FROM inscripcion_lista_espera
				WHERE institucion_id = :inst AND estado = 'ESPERANDO'""", inst)).isEqualTo(19);
	}

	private void sembrarInscriptos(String inst, String oferta, int cantidad) {
		for (int i = 0; i < cantidad; i++) {
			jdbc.sql("""
					INSERT INTO inscripcion_solicitud (id, institucion_id, alumno_id, oferta_id, estado, origen)
					VALUES (gen_random_uuid(), :inst, :alumno, :oferta, 'CONFIRMADA', 'DIRECTA')""")
				.param("inst", inst)
				.param("alumno", String.format("SYN-S%03d", i))
				.param("oferta", oferta)
				.update();
		}
	}

	/** Lanza n tareas que arrancan a la vez y devuelve sus resultados en orden de envio. */
	private static List<Resultado> concurrente(int n, Tarea tarea) throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(n);
		CountDownLatch arranque = new CountDownLatch(1);
		List<Future<Resultado>> futuros = new ArrayList<>();
		try {
			for (int i = 0; i < n; i++) {
				int indice = i;
				futuros.add(pool.submit(() -> {
					arranque.await();
					return tarea.ejecutar(indice);
				}));
			}
			arranque.countDown();
			List<Resultado> resultados = new ArrayList<>();
			for (Future<Resultado> futuro : futuros) {
				resultados.add(futuro.get(120, TimeUnit.SECONDS));
			}
			return resultados;
		}
		finally {
			pool.shutdownNow();
		}
	}

	@FunctionalInterface
	private interface Tarea {

		Resultado ejecutar(int indice);

	}

}
