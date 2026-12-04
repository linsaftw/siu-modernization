package ar.linsaftw.demo.inscripcion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ar.linsaftw.demo.inscripcion.InscripcionService.Resultado;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Numero de recibo REC-AAAA-NNNNNN por institucion (secuencia sin huecos bajo concurrencia), replay
 * con el mismo numero y carrera de la oferta respetada por listado y solicitud.
 */
class InscripcionNumeroReciboTest extends InscripcionPruebaBase {

	private static final Pattern NUMERO = Pattern.compile("REC-\\d{4}-\\d{6}");
	private static final int PETICIONES = 40;

	@Autowired
	private InscripcionService servicio;

	@Test
	void recibosConcurrentesTienenNumerosUnicosSinHuecos() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-NUM", PETICIONES + 10, 0, null);

		List<Resultado> resultados = concurrente(PETICIONES,
				i -> servicio.inscribir(alumno(inst, String.format("SYN-N%03d", i)), "OF-NUM", "k-num-" + i));

		assertThat(resultados).allSatisfy(r -> {
			assertThat(r.estado()).isEqualTo("CONFIRMADA");
			assertThat(r.numeroRecibo()).isNotNull().matches(NUMERO);
		});
		List<String> numeros = resultados.stream().map(Resultado::numeroRecibo).toList();
		assertThat(numeros).doesNotHaveDuplicates();
		int anio = Integer.parseInt(numeros.getFirst().substring(4, 8));
		List<Integer> secuencias = numeros.stream().map(n -> Integer.parseInt(n.substring(9))).sorted().toList();
		assertThat(secuencias).containsExactlyElementsOf(IntStream.rangeClosed(1, PETICIONES).boxed().toList());
		assertThat(anio).isEqualTo(anioActualDb());
		assertThat(jdbc.sql("SELECT count(*) FROM inscripcion_recibo WHERE institucion_id = :inst AND tipo = 'INSCRIPCION'")
			.param("inst", inst).query(Long.class).single()).isEqualTo(PETICIONES);
	}

	@Test
	void replayDevuelveElMismoNumeroDeRecibo() throws Exception {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-RPL", 5, 0, null);

		Resultado primera = servicio.inscribir(alumno(inst, "SYN-RPL"), "OF-RPL", "k-rpl");
		Resultado replay = servicio.inscribir(alumno(inst, "SYN-RPL"), "OF-RPL", "k-rpl");

		assertThat(primera.numeroRecibo()).matches(NUMERO);
		assertThat(replay.reproducido()).isTrue();
		assertThat(replay.numeroRecibo()).isEqualTo(primera.numeroRecibo());
		assertThat(servicio.recibos(alumno(inst, "SYN-RPL"), primera.solicitudId()))
			.singleElement()
			.satisfies(r -> {
				assertThat(r.numeroRecibo()).isEqualTo(primera.numeroRecibo());
				assertThat(r.contenido()).contains("numero: " + primera.numeroRecibo());
			});
	}

	@Test
	void listaDeEsperaNoEmiteNumeroDeRecibo() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-ESP", 1, 1, null);

		Resultado espera = servicio.inscribir(alumno(inst, "SYN-ESP"), "OF-ESP", "k-esp");

		assertThat(espera.estado()).isEqualTo("EN_ESPERA");
		assertThat(espera.numeroRecibo()).isNull();
	}

	@Test
	void ofertaSeListaYSeInscribePorCarrera() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-TDS", 5, 0, null);
		crearOferta(inst, "OF-ADM", 5, 0, null);
		jdbc.sql("UPDATE inscripcion_oferta SET carrera_id = 'ADM' WHERE institucion_id = :inst AND oferta_id = 'OF-ADM'")
			.param("inst", inst).update();
		var alumno = alumno(inst, "SYN-CAR");

		assertThat(servicio.ofertas(alumno, "TDS", 0, 20)).extracting(InscripcionModelos.Oferta::ofertaId)
			.containsExactly("OF-TDS");
		assertThat(servicio.ofertas(alumno, "ADM", 0, 20)).extracting(InscripcionModelos.Oferta::ofertaId)
			.containsExactly("OF-ADM");
		assertThat(servicio.ofertas(alumno, null, 0, 20)).extracting(InscripcionModelos.Oferta::carreraId)
			.containsExactlyInAnyOrder("TDS", "ADM");

		assertThatThrownBy(() -> servicio.inscribir(alumno, "OF-ADM", "TDS", "k-car-1"))
			.isInstanceOfSatisfying(InscripcionException.class,
					e -> assertThat(e.codigo()).isEqualTo("oferta_de_otra_carrera"));
		Resultado ok = servicio.inscribir(alumno, "OF-ADM", "ADM", "k-car-2");
		assertThat(ok.estado()).isEqualTo("CONFIRMADA");
		assertThat(ok.numeroRecibo()).matches(NUMERO);
	}

	private long anioActualDb() {
		return jdbc.sql("SELECT extract(year FROM now() AT TIME ZONE 'UTC')::int").query(Long.class).single();
	}

	private List<Resultado> concurrente(int n, java.util.function.IntFunction<Resultado> operacion) throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(n);
		CountDownLatch arranque = new CountDownLatch(1);
		List<Future<Resultado>> futuros = new ArrayList<>();
		try {
			for (int i = 0; i < n; i++) {
				final int indice = i;
				futuros.add(pool.submit(() -> {
					arranque.await();
					return operacion.apply(indice);
				}));
			}
			arranque.countDown();
			List<Resultado> salida = new ArrayList<>();
			for (Future<Resultado> f : futuros) {
				salida.add(Objects.requireNonNull(f.get(60, TimeUnit.SECONDS)));
			}
			return salida;
		}
		finally {
			pool.shutdownNow();
		}
	}
}
