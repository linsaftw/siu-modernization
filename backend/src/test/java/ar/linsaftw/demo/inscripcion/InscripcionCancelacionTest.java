package ar.linsaftw.demo.inscripcion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ar.linsaftw.demo.inscripcion.InscripcionModelos.Recibo;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Solicitud;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** G02: cancelacion reversible segun reglas (plazo, propiedad), recibos durables y trazabilidad. */
class InscripcionCancelacionTest extends InscripcionPruebaBase {

	@Autowired
	private InscripcionService servicio;

	@Test
	void cancelarLibraElCupoYPromueveAlPrimeroDeLaEspera() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-C1", 1, 0, null);

		var a = servicio.inscribir(alumno(inst, "SYN-CA"), "OF-C1", "k-ca");
		var b = servicio.inscribir(alumno(inst, "SYN-CB"), "OF-C1", "k-cb");
		var c = servicio.inscribir(alumno(inst, "SYN-CC"), "OF-C1", "k-cc");
		assertThat(a.estado()).isEqualTo("CONFIRMADA");
		assertThat(b.posicionEspera()).isEqualTo(1);
		assertThat(c.posicionEspera()).isEqualTo(2);

		Solicitud cancelada = servicio.cancelar(alumno(inst, "SYN-CA"), a.solicitudId());

		assertThat(cancelada.estado()).isEqualTo("CANCELADA");
		assertThat(cancelada.canceladaAt()).isNotNull();
		assertThat(cupoOcupado(inst, "OF-C1")).isEqualTo(1);
		List<Solicitud> historialB = servicio.historial(alumno(inst, "SYN-CB"), 0, 10);
		assertThat(historialB).singleElement().satisfies(s -> {
			assertThat(s.estado()).isEqualTo("CONFIRMADA");
			assertThat(s.origen()).isEqualTo("PROMOCION");
		});
		assertThat(servicio.listaDeEspera(alumno(inst, "SYN-CC")))
			.singleElement()
			.satisfies(e -> assertThat(e.posicion()).isEqualTo(1));
	}

	@Test
	void recibosDeInscripcionYAnulacionSonVerificables() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-C2", 3, 0, null);
		var a = servicio.inscribir(alumno(inst, "SYN-RA"), "OF-C2", "k-ra");

		servicio.cancelar(alumno(inst, "SYN-RA"), a.solicitudId());
		List<Recibo> recibos = servicio.recibos(alumno(inst, "SYN-RA"), a.solicitudId());

		assertThat(recibos).extracting(Recibo::tipo).containsExactly("INSCRIPCION", "ANULACION");
		assertThat(recibos).allSatisfy(r -> {
			assertThat(r.sha256()).hasSize(64);
			assertThat(ReciboInscripcion.sha256Hex(r.contenido())).isEqualTo(r.sha256());
			assertThat(r.contenido()).contains("institucion: " + inst, "alumno: SYN-RA");
		});
	}

	@Test
	void cancelarYReactivarVuelveAOcuparElCupoSiHayLugar() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-C3", 1, 0, null);
		var a = servicio.inscribir(alumno(inst, "SYN-RV"), "OF-C3", "k-rv");
		servicio.cancelar(alumno(inst, "SYN-RV"), a.solicitudId());
		assertThat(cupoOcupado(inst, "OF-C3")).isZero();

		Solicitud reactivada = servicio.reactivar(alumno(inst, "SYN-RV"), a.solicitudId());

		assertThat(reactivada.estado()).isEqualTo("CONFIRMADA");
		assertThat(reactivada.canceladaAt()).isNull();
		assertThat(cupoOcupado(inst, "OF-C3")).isEqualTo(1);
	}

	@Test
	void reactivarSinCupoRespondeCupoAgotadoYNoCambiaNada() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-C4", 1, 0, null);
		var a = servicio.inscribir(alumno(inst, "SYN-AA"), "OF-C4", "k-aa");
		servicio.cancelar(alumno(inst, "SYN-AA"), a.solicitudId());
		servicio.inscribir(alumno(inst, "SYN-BB"), "OF-C4", "k-bb");

		assertThatThrownBy(() -> servicio.reactivar(alumno(inst, "SYN-AA"), a.solicitudId()))
			.isInstanceOfSatisfying(InscripcionException.class,
					e -> assertThat(e.codigo()).isEqualTo("cupo_agotado"));
		assertThat(cupoOcupado(inst, "OF-C4")).isEqualTo(1);
		assertThat(servicio.historial(alumno(inst, "SYN-AA"), 0, 5)).singleElement()
			.satisfies(s -> assertThat(s.estado()).isEqualTo("CANCELADA"));
	}

	@Test
	void bajaFueraDePlazoSeRechazaSinCambios() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-C5", 2, 0, OffsetDateTime.now().minusDays(1));
		var a = servicio.inscribir(alumno(inst, "SYN-PL"), "OF-C5", "k-pl");

		assertThatThrownBy(() -> servicio.cancelar(alumno(inst, "SYN-PL"), a.solicitudId()))
			.isInstanceOfSatisfying(InscripcionException.class,
					e -> assertThat(e.codigo()).isEqualTo("fuera_de_plazo_baja"));
		assertThat(cupoOcupado(inst, "OF-C5")).isEqualTo(1);
	}

	@Test
	void noSePuedeCancelarLaSolicitudDeOtroAlumno() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-C6", 2, 0, null);
		var ajena = servicio.inscribir(alumno(inst, "SYN-DUE"), "OF-C6", "k-due");

		assertThatThrownBy(() -> servicio.cancelar(alumno(inst, "SYN-OTRO"), ajena.solicitudId()))
			.isInstanceOfSatisfying(InscripcionException.class,
					e -> assertThat(e.estado().value()).isEqualTo(404));
		assertThat(servicio.historial(alumno(inst, "SYN-DUE"), 0, 5)).singleElement()
			.satisfies(s -> assertThat(s.estado()).isEqualTo("CONFIRMADA"));
	}

	@Test
	void bajaDeListaDeEsperaLiberaElTurno() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-C7", 1, 0, null);
		servicio.inscribir(alumno(inst, "SYN-L1"), "OF-C7", "k-l1");
		servicio.inscribir(alumno(inst, "SYN-L2"), "OF-C7", "k-l2");
		var espera = servicio.listaDeEspera(alumno(inst, "SYN-L2")).getFirst();

		servicio.bajaDeListaEspera(alumno(inst, "SYN-L2"), espera.id());

		assertThat(servicio.listaDeEspera(alumno(inst, "SYN-L2"))).isEmpty();
		assertThat(contar("""
				SELECT count(*) FROM inscripcion_lista_espera
				WHERE institucion_id = :inst AND estado = 'BAJA'""", inst)).isEqualTo(1);
	}

	@Test
	void requisitoNoCumplidoRechazaSinEscribirNada() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-C8", 2, 0, null);
		exigirMateria(inst, "OF-C8", "SYN-MAT1");

		assertThatThrownBy(() -> servicio.inscribir(alumno(inst, "SYN-RQ"), "OF-C8", "k-rq"))
			.isInstanceOfSatisfying(InscripcionException.class,
					e -> assertThat(e.codigo()).isEqualTo("requisitos_no_cumplidos"));
		assertThat(cupoOcupado(inst, "OF-C8")).isZero();
		assertThat(contar("SELECT count(*) FROM inscripcion_idempotencia WHERE institucion_id = :inst", inst))
			.isZero();
	}

	@Test
	void requisitoCumplidoPermiteInscribir() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-C9", 2, 0, null);
		exigirMateria(inst, "OF-C9", "SYN-MAT2");
		aprobarMateria(inst, "SYN-RQ2", "SYN-MAT2");

		var r = servicio.inscribir(alumno(inst, "SYN-RQ2"), "OF-C9", "k-rq2");

		assertThat(r.estado()).isEqualTo("CONFIRMADA");
	}

}
