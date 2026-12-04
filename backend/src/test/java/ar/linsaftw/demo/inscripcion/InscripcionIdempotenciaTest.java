package ar.linsaftw.demo.inscripcion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ar.linsaftw.demo.inscripcion.InscripcionService.Resultado;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** G02: inscripcion idempotente por Idempotency-Key, con hash del cuerpo (T-11). */
class InscripcionIdempotenciaTest extends InscripcionPruebaBase {

	@Autowired
	private InscripcionService servicio;

	@Test
	void mismaClaveYMismoCuerpoDevuelveElMismoResultadoSinDuplicar() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-I1", 5, 0, null);

		Resultado primero = servicio.inscribir(alumno(inst, "SYN-I1"), "OF-I1", "clave-001");
		Resultado repetido = servicio.inscribir(alumno(inst, "SYN-I1"), "OF-I1", "clave-001");

		assertThat(primero.reproducido()).isFalse();
		assertThat(repetido.reproducido()).isTrue();
		assertThat(repetido.httpStatus()).isEqualTo(primero.httpStatus());
		assertThat(repetido.solicitudId()).isEqualTo(primero.solicitudId());
		assertThat(cupoOcupado(inst, "OF-I1")).isEqualTo(1);
		assertThat(contar("SELECT count(*) FROM inscripcion_solicitud WHERE institucion_id = :inst", inst))
			.isEqualTo(1);
	}

	@Test
	void mismaClaveConOtroCuerpoRespondeCon422SinEscribir() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-I2", 5, 0, null);
		crearOferta(inst, "OF-I3", 5, 0, null);
		servicio.inscribir(alumno(inst, "SYN-I2"), "OF-I2", "clave-002");

		assertThatThrownBy(() -> servicio.inscribir(alumno(inst, "SYN-I2"), "OF-I3", "clave-002"))
			.isInstanceOfSatisfying(InscripcionException.class, e -> {
				assertThat(e.estado().value()).isEqualTo(422);
				assertThat(e.codigo()).isEqualTo("clave_con_otro_cuerpo");
			});
		assertThat(cupoOcupado(inst, "OF-I3")).isZero();
		assertThat(contar("SELECT count(*) FROM inscripcion_solicitud WHERE institucion_id = :inst", inst))
			.isEqualTo(1);
	}

	@Test
	void laMismaClaveEnOtroAlumnoEsUnaPeticionIndependiente() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-I4", 5, 0, null);

		Resultado a = servicio.inscribir(alumno(inst, "SYN-IA"), "OF-I4", "clave-compartida");
		Resultado b = servicio.inscribir(alumno(inst, "SYN-IB"), "OF-I4", "clave-compartida");

		assertThat(a.solicitudId()).isNotEqualTo(b.solicitudId());
		assertThat(a.reproducido()).isFalse();
		assertThat(b.reproducido()).isFalse();
		assertThat(cupoOcupado(inst, "OF-I4")).isEqualTo(2);
	}

	@Test
	void unaInscripcionActivaNoSeDuplicaConOtraClave() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-I5", 5, 0, null);
		servicio.inscribir(alumno(inst, "SYN-I5"), "OF-I5", "clave-A");

		assertThatThrownBy(() -> servicio.inscribir(alumno(inst, "SYN-I5"), "OF-I5", "clave-B"))
			.isInstanceOfSatisfying(InscripcionException.class,
					e -> assertThat(e.codigo()).isEqualTo("ya_inscripto"));
		assertThat(cupoOcupado(inst, "OF-I5")).isEqualTo(1);
	}

	@Test
	void unaOfertaDeOtraInstitucionNoSeAlcanza() {
		String instA = nuevaInstitucion();
		String instB = nuevaInstitucion();
		crearOferta(instA, "OF-T", 5, 0, null);

		assertThatThrownBy(() -> servicio.inscribir(alumno(instB, "SYN-T1"), "OF-T", "clave-T"))
			.isInstanceOfSatisfying(InscripcionException.class,
					e -> assertThat(e.codigo()).isEqualTo("oferta_no_encontrada"));
		assertThat(cupoOcupado(instA, "OF-T")).isZero();
	}

}
