package ar.linsaftw.demo.inscripcion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;

/** R-01: la auditoria de inscripciones es append-only; el cupo no puede superar el total. */
class InscripcionAuditoriaTest extends InscripcionPruebaBase {

	@Autowired
	private InscripcionService servicio;

	@Test
	void auditoriaNoAdmiteUpdateDeleteNiTruncate() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-AU", 2, 0, null);
		servicio.inscribir(alumno(inst, "SYN-AU1"), "OF-AU", "k-au1");
		assertThat(contar("SELECT count(*) FROM inscripcion_auditoria WHERE institucion_id = :inst", inst))
			.isEqualTo(1);

		assertThatThrownBy(() -> jdbc.sql("UPDATE inscripcion_auditoria SET detalle = 'alterado' "
				+ "WHERE institucion_id = :inst").param("inst", inst).update())
			.isInstanceOf(DataAccessException.class);
		assertThatThrownBy(() -> jdbc.sql("DELETE FROM inscripcion_auditoria WHERE institucion_id = :inst")
				.param("inst", inst).update())
			.isInstanceOf(DataAccessException.class);
		assertThatThrownBy(() -> jdbc.sql("TRUNCATE inscripcion_auditoria").update())
			.isInstanceOf(DataAccessException.class);
	}

	@Test
	void cupoOcupadoNoPuedeSuperarElTotalAunqueSeEscribaSQLDirecto() {
		String inst = nuevaInstitucion();
		crearOferta(inst, "OF-CK", 1, 1, null);

		assertThatThrownBy(() -> jdbc.sql("UPDATE inscripcion_oferta SET cupo_ocupado = 2 "
				+ "WHERE institucion_id = :inst AND oferta_id = 'OF-CK'").param("inst", inst).update())
			.isInstanceOf(DataAccessException.class);
		assertThat(cupoOcupado(inst, "OF-CK")).isEqualTo(1);
	}

}
