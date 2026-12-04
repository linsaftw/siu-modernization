package ar.linsaftw.demo.inscripcion;

import java.time.OffsetDateTime;
import java.util.UUID;

/** Proyecciones de lectura de las tablas inscripcion_*. */
final class InscripcionModelos {

	private InscripcionModelos() {
	}

	record Oferta(String ofertaId, String codigo, String nombre, int cupoTotal, int cupoOcupado, boolean abierta,
			OffsetDateTime bajaHasta, String carreraId) {

		int lugaresLibres() {
			return cupoTotal - cupoOcupado;
		}

	}

	record Solicitud(UUID id, String institucionId, String alumnoId, String ofertaId, String estado, String origen,
			OffsetDateTime creadaAt, OffsetDateTime canceladaAt) {
	}

	record Recibo(long id, String numeroRecibo, UUID solicitudId, String tipo, OffsetDateTime eventoAt, String contenido,
			String sha256) {
	}

	record Espera(long id, String institucionId, String ofertaId, String alumnoId, String estado) {
	}

	record Idempotencia(String hashCuerpo, Integer httpStatus, String estado, String ofertaId, UUID solicitudId,
			Long esperaId, Integer posicionEspera, String numeroRecibo) {
	}

}
