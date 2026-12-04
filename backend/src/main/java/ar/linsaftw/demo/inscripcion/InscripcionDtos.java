package ar.linsaftw.demo.inscripcion;

import ar.linsaftw.demo.inscripcion.InscripcionModelos.Oferta;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Recibo;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Solicitud;
import ar.linsaftw.demo.inscripcion.InscripcionService.EsperaVista;
import ar.linsaftw.demo.inscripcion.InscripcionService.Resultado;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.UUID;

/** Cuerpos JSON de la API /api/demo/v1/inscripcion. Ningun campo de negocio es escribible por el cliente. */
final class InscripcionDtos {

	private InscripcionDtos() {
	}

	/** carreraId es opcional: si viene, la oferta debe pertenecer a esa carrera (422 si no). */
	record InscripcionRequest(@NotBlank @Size(max = 64) String ofertaId, @Size(max = 32) String carreraId) {
	}

	record InscripcionRespuesta(String estado, String ofertaId, UUID solicitudId, Long esperaId,
			Integer posicionEspera, boolean reproducida, String numeroRecibo) {

		static InscripcionRespuesta de(Resultado r) {
			return new InscripcionRespuesta(r.estado(), r.ofertaId(), r.solicitudId(), r.esperaId(),
					r.posicionEspera(), r.reproducido(), r.numeroRecibo());
		}

	}

	record SolicitudDto(UUID id, String ofertaId, String estado, String origen, OffsetDateTime creadaAt,
			OffsetDateTime canceladaAt) {

		static SolicitudDto de(Solicitud s) {
			return new SolicitudDto(s.id(), s.ofertaId(), s.estado(), s.origen(), s.creadaAt(), s.canceladaAt());
		}

	}

	record ReciboDto(long id, String numeroRecibo, UUID solicitudId, String tipo, OffsetDateTime emitidoAt,
			String contenido, String sha256) {

		static ReciboDto de(Recibo r) {
			return new ReciboDto(r.id(), r.numeroRecibo(), r.solicitudId(), r.tipo(), r.eventoAt(), r.contenido(),
					r.sha256());
		}

	}

	record OfertaDto(String ofertaId, String codigo, String nombre, String carreraId, int cupoTotal,
			int lugaresLibres, boolean abierta, OffsetDateTime bajaHasta) {

		static OfertaDto de(Oferta o) {
			return new OfertaDto(o.ofertaId(), o.codigo(), o.nombre(), o.carreraId(), o.cupoTotal(),
					o.lugaresLibres(), o.abierta(), o.bajaHasta());
		}

	}

	record EsperaDto(long id, String ofertaId, String estado, int posicion) {

		static EsperaDto de(EsperaVista e) {
			return new EsperaDto(e.id(), e.ofertaId(), e.estado(), e.posicion());
		}

	}

}
