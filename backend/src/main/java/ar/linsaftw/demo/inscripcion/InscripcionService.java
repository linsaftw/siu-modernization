package ar.linsaftw.demo.inscripcion;

import ar.linsaftw.demo.inscripcion.InscripcionModelos.Espera;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Idempotencia;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Oferta;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Recibo;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Solicitud;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Reglas de inscripcion (G02) y cupos concurrentes (G03).
 *
 * <p>Cada operacion que cambia estado corre en una sola transaccion PostgreSQL. El cupo se toma
 * con SELECT ... FOR UPDATE sobre la oferta: dos peticiones sobre el ultimo cupo se serializan
 * en la base, nunca se confirman ambas. Ante bloqueo o deadlock la transaccion se reintenta
 * de forma acotada; la idempotencia garantiza que el reintento no duplique nada.
 */
@Service
public class InscripcionService {

	static final int MAX_INTENTOS = 3;

	private static final Set<String> ESTADOS_SQL_BLOQUEO = Set.of("40001", "40P01", "55P03");

	private final InscripcionRepository repo;
	private final TransactionTemplate tx;

	public InscripcionService(InscripcionRepository repo, PlatformTransactionManager transactionManager) {
		this.repo = repo;
		this.tx = new TransactionTemplate(transactionManager);
	}

	/** Resultado de una inscripcion; reproducido=true cuando salio de la tabla de idempotencia. */
	public record Resultado(int httpStatus, String estado, String ofertaId, UUID solicitudId, Long esperaId,
			Integer posicionEspera, boolean reproducido, String numeroRecibo) {
	}

	/** Entrada de la lista de espera con su posicion actual. */
	public record EsperaVista(long id, String ofertaId, String estado, int posicion) {
	}

	public Resultado inscribir(IdentidadAlumno quien, String ofertaId, String clave) {
		return inscribir(quien, ofertaId, null, clave);
	}

	/** carreraId opcional: si viene, la oferta debe pertenecer a esa carrera (422 si no). */
	public Resultado inscribir(IdentidadAlumno quien, String ofertaId, String carreraId, String clave) {
		String hashCuerpo = ReciboInscripcion.sha256Hex("ofertaId=" + ofertaId + "|carreraId=" + (carreraId == null ? "" : carreraId));
		return reintentandoBloqueos(
				() -> tx.execute(estado -> inscribirEnTransaccion(quien, ofertaId, carreraId, clave, hashCuerpo)));
	}

	public Solicitud cancelar(IdentidadAlumno quien, UUID solicitudId) {
		return reintentandoBloqueos(() -> tx.execute(estado -> cancelarEnTransaccion(quien, solicitudId)));
	}

	public Solicitud reactivar(IdentidadAlumno quien, UUID solicitudId) {
		return reintentandoBloqueos(() -> tx.execute(estado -> reactivarEnTransaccion(quien, solicitudId)));
	}

	public void bajaDeListaEspera(IdentidadAlumno quien, long esperaId) {
		reintentandoBloqueos(() -> tx.execute(estado -> {
			bajaDeListaEsperaEnTransaccion(quien, esperaId);
			return null;
		}));
	}

	public List<Oferta> ofertas(IdentidadAlumno quien, String carreraId, int pagina, int tamano) {
		return repo.listarOfertas(quien.institucionId(), carreraId, tamano, pagina * tamano);
	}

	public List<Solicitud> historial(IdentidadAlumno quien, int pagina, int tamano) {
		return repo.listarSolicitudes(quien.institucionId(), quien.alumnoId(), tamano, pagina * tamano);
	}

	public List<Recibo> recibos(IdentidadAlumno quien, UUID solicitudId) {
		solicitudDelAlumno(quien, solicitudId);
		return repo.recibos(quien.institucionId(), solicitudId);
	}

	public List<EsperaVista> listaDeEspera(IdentidadAlumno quien) {
		String inst = quien.institucionId();
		return repo.esperasActivas(inst, quien.alumnoId()).stream()
			.map(e -> new EsperaVista(e.id(), e.ofertaId(), e.estado(),
					repo.posicionEspera(inst, e.ofertaId(), e.id())))
			.toList();
	}

	// ---- transacciones ----

	private Resultado inscribirEnTransaccion(IdentidadAlumno quien, String ofertaId, String carreraId, String clave,
			String hashCuerpo) {
		String inst = quien.institucionId();
		String alumno = quien.alumnoId();
		repo.fijarTiempos();

		if (repo.reclamarIdempotencia(inst, alumno, clave, hashCuerpo) == 0) {
			return reproducir(inst, alumno, clave, hashCuerpo);
		}

		Instant ahora = repo.ahora();
		Oferta oferta = repo.bloquearOferta(inst, ofertaId)
			.orElseThrow(() -> new InscripcionException(HttpStatus.NOT_FOUND, "oferta_no_encontrada",
					"La oferta no existe en la institucion."));
		if (carreraId != null && !carreraId.equals(oferta.carreraId())) {
			throw new InscripcionException(HttpStatus.UNPROCESSABLE_ENTITY, "oferta_de_otra_carrera",
					"La oferta no pertenece a la carrera indicada.");
		}
		if (!oferta.abierta()) {
			throw new InscripcionException(HttpStatus.UNPROCESSABLE_ENTITY, "oferta_cerrada",
					"La oferta no admite inscripciones.");
		}
		if (!repo.cumpleRequisitos(inst, ofertaId, alumno)) {
			throw new InscripcionException(HttpStatus.UNPROCESSABLE_ENTITY, "requisitos_no_cumplidos",
					"Faltan materias requeridas para esta oferta.");
		}
		if (repo.solicitudActiva(inst, alumno, ofertaId).isPresent()) {
			throw new InscripcionException(HttpStatus.CONFLICT, "ya_inscripto",
					"El alumno ya tiene una inscripcion activa en esta oferta.");
		}
		if (repo.esperaActiva(inst, ofertaId, alumno).isPresent()) {
			throw new InscripcionException(HttpStatus.CONFLICT, "ya_en_lista_espera",
					"El alumno ya figura en la lista de espera de esta oferta.");
		}

		Resultado resultado;
		if (oferta.cupoOcupado() < oferta.cupoTotal()) {
			repo.ajustarOcupado(inst, ofertaId, 1);
			UUID solicitud = repo.insertarSolicitud(inst, alumno, ofertaId, "DIRECTA", ahora);
			String numero = repo.insertarRecibo(inst, solicitud, alumno, ofertaId, "INSCRIPCION", ahora);
			repo.auditar(inst, alumno, "INSCRIBIR", solicitud, ofertaId, "cupo confirmado");
			resultado = new Resultado(HttpStatus.CREATED.value(), "CONFIRMADA", ofertaId, solicitud, null, null,
					false, numero);
		} else {
			long espera = repo.encolar(inst, ofertaId, alumno, ahora);
			int posicion = repo.posicionEspera(inst, ofertaId, espera);
			repo.auditar(inst, alumno, "EN_ESPERA", null, ofertaId, "sin cupo; lista de espera " + espera);
			resultado = new Resultado(HttpStatus.ACCEPTED.value(), "EN_ESPERA", ofertaId, null, espera, posicion,
					false, null);
		}

		repo.completarIdempotencia(inst, alumno, clave, resultado.httpStatus(), resultado.estado(), ofertaId,
				resultado.solicitudId(), resultado.esperaId(), resultado.posicionEspera(), resultado.numeroRecibo());
		return resultado;
	}

	private Resultado reproducir(String inst, String alumno, String clave, String hashCuerpo) {
		Idempotencia previo = repo.leerIdempotencia(inst, alumno, clave)
			.orElseThrow(() -> new InscripcionException(HttpStatus.CONFLICT, "idempotencia_en_curso",
					"La peticion con esta clave todavia se esta procesando."));
		if (!previo.hashCuerpo().equals(hashCuerpo)) {
			throw new InscripcionException(HttpStatus.UNPROCESSABLE_ENTITY, "clave_con_otro_cuerpo",
					"La Idempotency-Key ya se uso con un cuerpo distinto.");
		}
		return new Resultado(previo.httpStatus(), previo.estado(), previo.ofertaId(), previo.solicitudId(),
				previo.esperaId(), previo.posicionEspera(), true, previo.numeroRecibo());
	}

	private Solicitud cancelarEnTransaccion(IdentidadAlumno quien, UUID solicitudId) {
		String inst = quien.institucionId();
		String alumno = quien.alumnoId();
		repo.fijarTiempos();
		Instant ahora = repo.ahora();

		Solicitud lectura = solicitudDelAlumno(quien, solicitudId);
		Oferta oferta = repo.bloquearOferta(inst, lectura.ofertaId()).orElseThrow();
		Solicitud bloqueada = repo.bloquearSolicitud(inst, solicitudId).orElseThrow();
		if (!"CONFIRMADA".equals(bloqueada.estado())) {
			throw new InscripcionException(HttpStatus.CONFLICT, "no_activa",
					"La solicitud ya no esta confirmada.");
		}
		verificarPlazo(oferta, ahora);

		repo.cancelarSolicitud(inst, solicitudId, ahora);
		repo.insertarRecibo(inst, solicitudId, alumno, oferta.ofertaId(), "ANULACION", ahora);
		repo.auditar(inst, alumno, "CANCELAR", solicitudId, oferta.ofertaId(), "baja del alumno");

		Optional<Espera> primera = repo.primeraEspera(inst, oferta.ofertaId());
		if (primera.isPresent()) {
			Espera siguiente = primera.get();
			repo.marcarEspera(inst, siguiente.id(), "PROMOVIDO");
			UUID nueva = repo.insertarSolicitud(inst, siguiente.alumnoId(), oferta.ofertaId(), "PROMOCION", ahora);
			repo.insertarRecibo(inst, nueva, siguiente.alumnoId(), oferta.ofertaId(), "INSCRIPCION", ahora);
			repo.auditar(inst, alumno, "PROMOVER", nueva, oferta.ofertaId(),
					"cupo transferido desde lista de espera " + siguiente.id());
		} else {
			repo.ajustarOcupado(inst, oferta.ofertaId(), -1);
		}
		return repo.leerSolicitud(inst, solicitudId).orElseThrow();
	}

	private Solicitud reactivarEnTransaccion(IdentidadAlumno quien, UUID solicitudId) {
		String inst = quien.institucionId();
		String alumno = quien.alumnoId();
		repo.fijarTiempos();
		Instant ahora = repo.ahora();

		Solicitud lectura = solicitudDelAlumno(quien, solicitudId);
		if (!"CANCELADA".equals(lectura.estado())) {
			throw new InscripcionException(HttpStatus.CONFLICT, "no_cancelada",
					"Solo se puede reactivar una inscripcion cancelada.");
		}
		Oferta oferta = repo.bloquearOferta(inst, lectura.ofertaId()).orElseThrow();
		Solicitud bloqueada = repo.bloquearSolicitud(inst, solicitudId).orElseThrow();
		if (!"CANCELADA".equals(bloqueada.estado())) {
			throw new InscripcionException(HttpStatus.CONFLICT, "no_cancelada",
					"Solo se puede reactivar una inscripcion cancelada.");
		}
		verificarPlazo(oferta, ahora);
		if (repo.solicitudActiva(inst, alumno, oferta.ofertaId()).isPresent()) {
			throw new InscripcionException(HttpStatus.CONFLICT, "ya_inscripto",
					"El alumno ya tiene una inscripcion activa en esta oferta.");
		}
		if (repo.esperaActiva(inst, oferta.ofertaId(), alumno).isPresent()) {
			throw new InscripcionException(HttpStatus.CONFLICT, "ya_en_lista_espera",
					"El alumno figura en la lista de espera; no puede reactivar.");
		}
		if (oferta.cupoOcupado() >= oferta.cupoTotal()) {
			throw new InscripcionException(HttpStatus.CONFLICT, "cupo_agotado",
					"No hay cupo disponible para reactivar la inscripcion.");
		}

		repo.ajustarOcupado(inst, oferta.ofertaId(), 1);
		repo.reactivarSolicitud(inst, solicitudId);
		repo.insertarRecibo(inst, solicitudId, alumno, oferta.ofertaId(), "INSCRIPCION", ahora);
		repo.auditar(inst, alumno, "REACTIVAR", solicitudId, oferta.ofertaId(), "reactivacion del alumno");
		return repo.leerSolicitud(inst, solicitudId).orElseThrow();
	}

	private void bajaDeListaEsperaEnTransaccion(IdentidadAlumno quien, long esperaId) {
		String inst = quien.institucionId();
		repo.fijarTiempos();
		Espera lectura = repo.leerEspera(inst, esperaId, false)
			.filter(e -> e.alumnoId().equals(quien.alumnoId()))
			.orElseThrow(() -> new InscripcionException(HttpStatus.NOT_FOUND, "espera_no_encontrada",
					"No existe ese registro en la lista de espera."));
		repo.bloquearOferta(inst, lectura.ofertaId());
		Espera bloqueada = repo.leerEspera(inst, esperaId, true)
			.filter(e -> "ESPERANDO".equals(e.estado()))
			.orElseThrow(() -> new InscripcionException(HttpStatus.CONFLICT, "no_en_espera",
					"El registro ya no esta en espera."));
		repo.marcarEspera(inst, bloqueada.id(), "BAJA");
		repo.auditar(inst, quien.alumnoId(), "BAJA_ESPERA", null, bloqueada.ofertaId(),
				"baja de lista de espera " + bloqueada.id());
	}

	// ---- auxiliares ----

	private Solicitud solicitudDelAlumno(IdentidadAlumno quien, UUID solicitudId) {
		return repo.leerSolicitud(quien.institucionId(), solicitudId)
			.filter(s -> s.alumnoId().equals(quien.alumnoId()))
			.orElseThrow(() -> new InscripcionException(HttpStatus.NOT_FOUND, "solicitud_no_encontrada",
					"No existe esa solicitud para el alumno."));
	}

	private static void verificarPlazo(Oferta oferta, Instant ahora) {
		if (oferta.bajaHasta() != null && ahora.isAfter(oferta.bajaHasta().toInstant())) {
			throw new InscripcionException(HttpStatus.UNPROCESSABLE_ENTITY, "fuera_de_plazo_baja",
					"El plazo para dar de baja o reactivar la inscripcion ya vencio.");
		}
	}

	/** Reintenta solo ante bloqueo (lock_timeout o deadlock); cualquier otro error sale tal cual. */
	private <T> T reintentandoBloqueos(Supplier<T> operacion) {
		for (int intento = 1;; intento++) {
			try {
				return operacion.get();
			}
			catch (RuntimeException e) {
				if (!esBloqueo(e)) {
					throw e;
				}
				if (intento >= MAX_INTENTOS) {
					throw new InscripcionException(HttpStatus.SERVICE_UNAVAILABLE, "bloqueo_no_disponible",
							"No se pudo tomar el cupo a tiempo. Reintente en unos segundos.");
				}
			}
		}
	}

	private static boolean esBloqueo(Throwable error) {
		for (Throwable t = error; t != null; t = t.getCause()) {
			if (t instanceof PessimisticLockingFailureException) {
				return true;
			}
			if (t instanceof SQLException sql && ESTADOS_SQL_BLOQUEO.contains(sql.getSQLState())) {
				return true;
			}
			if (t.getCause() == t) {
				break;
			}
		}
		return false;
	}

}
