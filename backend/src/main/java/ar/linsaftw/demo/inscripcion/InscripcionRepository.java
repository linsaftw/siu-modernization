package ar.linsaftw.demo.inscripcion;

import ar.linsaftw.demo.inscripcion.InscripcionModelos.Espera;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Idempotencia;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Oferta;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Recibo;
import ar.linsaftw.demo.inscripcion.InscripcionModelos.Solicitud;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Acceso JDBC al modulo inscripcion. Todas las consultas filtran por institucion_id.
 * Los metodos marcados como bloqueo usan SELECT ... FOR UPDATE de PostgreSQL: el orden de
 * bloqueo es siempre idempotencia -> oferta -> solicitud/lista de espera, para evitar deadlocks.
 */
@Repository
class InscripcionRepository {

	private static final String SELECT_SOLICITUD = """
			SELECT id, institucion_id, alumno_id, oferta_id, estado, origen, creada_at, cancelada_at
			FROM inscripcion_solicitud
			""";

	private static final String SELECT_ESPERA = """
			SELECT id, institucion_id, oferta_id, alumno_id, estado
			FROM inscripcion_lista_espera
			""";

	private final JdbcClient jdbc;

	InscripcionRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Limites de la transaccion: fallo rapido ante bloqueos y consultas colgadas. */
	void fijarTiempos() {
		jdbc.sql("SET LOCAL lock_timeout = '5s'").update();
		jdbc.sql("SET LOCAL statement_timeout = '15s'").update();
	}

	Instant ahora() {
		return jdbc.sql("SELECT now()").query(OffsetDateTime.class).single().toInstant();
	}

	// ---- idempotencia ----

	/** Devuelve 1 si la clave es nueva para (institucion, alumno); 0 si ya existe (se reproduce). */
	int reclamarIdempotencia(String institucionId, String alumnoId, String clave, String hashCuerpo) {
		return jdbc.sql("""
				INSERT INTO inscripcion_idempotencia (institucion_id, alumno_id, clave, hash_cuerpo)
				VALUES (:inst, :alumno, :clave, :hash)
				ON CONFLICT (institucion_id, alumno_id, clave) DO NOTHING""")
			.param("inst", institucionId)
			.param("alumno", alumnoId)
			.param("clave", clave)
			.param("hash", hashCuerpo)
			.update();
	}

	Optional<Idempotencia> leerIdempotencia(String institucionId, String alumnoId, String clave) {
		return jdbc.sql("""
				SELECT hash_cuerpo, http_status, estado_resultado, oferta_id, solicitud_id, espera_id, posicion_espera, numero_recibo
				FROM inscripcion_idempotencia
				WHERE institucion_id = :inst AND alumno_id = :alumno AND clave = :clave""")
			.param("inst", institucionId)
			.param("alumno", alumnoId)
			.param("clave", clave)
			.query((rs, n) -> new Idempotencia(
					rs.getString("hash_cuerpo").trim(),
					rs.getObject("http_status", Integer.class),
					rs.getString("estado_resultado"),
					rs.getString("oferta_id"),
					rs.getObject("solicitud_id", UUID.class),
					rs.getObject("espera_id", Long.class),
					rs.getObject("posicion_espera", Integer.class), rs.getString("numero_recibo")))
			.optional();
	}

	void completarIdempotencia(String institucionId, String alumnoId, String clave, int httpStatus, String estado,
			String ofertaId, UUID solicitudId, Long esperaId, Integer posicion, String numeroRecibo) {
		jdbc.sql("""
				UPDATE inscripcion_idempotencia
				SET http_status = :http, estado_resultado = :estado, oferta_id = :oferta,
				    solicitud_id = :solicitud, espera_id = :espera, posicion_espera = :posicion, numero_recibo = :numero
				WHERE institucion_id = :inst AND alumno_id = :alumno AND clave = :clave""")
			.param("http", httpStatus)
			.param("estado", estado)
			.param("oferta", ofertaId)
			.param("solicitud", solicitudId)
			.param("espera", esperaId)
			.param("posicion", posicion)
			.param("numero", numeroRecibo)
			.param("inst", institucionId)
			.param("alumno", alumnoId)
			.param("clave", clave)
			.update();
	}

	// ---- ofertas y cupos ----

	/** Bloquea la fila de la oferta hasta el fin de la transaccion (cupo y estado). */
	Optional<Oferta> bloquearOferta(String institucionId, String ofertaId) {
		return jdbc.sql("""
				SELECT oferta_id, codigo, nombre, cupo_total, cupo_ocupado, abierta, baja_hasta, carrera_id
				FROM inscripcion_oferta
				WHERE institucion_id = :inst AND oferta_id = :oferta
				FOR UPDATE""")
			.param("inst", institucionId)
			.param("oferta", ofertaId)
			.query(InscripcionRepository::mapOferta)
			.optional();
	}

	/** Ofertas de la institucion; carreraId null = todas las carreras. */
	List<Oferta> listarOfertas(String institucionId, String carreraId, int limite, int desplazamiento) {
		String sql = """
				SELECT oferta_id, codigo, nombre, cupo_total, cupo_ocupado, abierta, baja_hasta, carrera_id
				FROM inscripcion_oferta
				WHERE institucion_id = :inst""" + (carreraId == null ? "" : """

				  AND carrera_id = :carrera""") + """

				ORDER BY codigo, oferta_id
				LIMIT :limite OFFSET :desplazamiento""";
		var consulta = jdbc.sql(sql)
			.param("inst", institucionId)
			.param("limite", limite)
			.param("desplazamiento", desplazamiento);
		if (carreraId != null) {
			consulta = consulta.param("carrera", carreraId);
		}
		return consulta.query(InscripcionRepository::mapOferta).list();
	}

	/** Cambia el cupo ocupado. El CHECK de la tabla impide superar cupo_total. */
	void ajustarOcupado(String institucionId, String ofertaId, int delta) {
		int filas = jdbc.sql("""
				UPDATE inscripcion_oferta SET cupo_ocupado = cupo_ocupado + :delta
				WHERE institucion_id = :inst AND oferta_id = :oferta""")
			.param("delta", delta)
			.param("inst", institucionId)
			.param("oferta", ofertaId)
			.update();
		if (filas != 1) {
			throw new IllegalStateException("oferta inexistente al ajustar cupo: " + ofertaId);
		}
	}

	/** Verdadero si el alumno aprobo todas las materias requeridas por la oferta. */
	boolean cumpleRequisitos(String institucionId, String ofertaId, String alumnoId) {
		Long faltantes = jdbc.sql("""
				SELECT count(*) FROM inscripcion_requisito r
				WHERE r.institucion_id = :inst AND r.oferta_id = :oferta
				  AND NOT EXISTS (
				    SELECT 1 FROM inscripcion_materia_aprobada m
				    WHERE m.institucion_id = r.institucion_id AND m.alumno_id = :alumno
				      AND m.materia_codigo = r.materia_requerida)""")
			.param("inst", institucionId)
			.param("oferta", ofertaId)
			.param("alumno", alumnoId)
			.query(Long.class)
			.single();
		return faltantes == 0;
	}

	// ---- solicitudes ----

	Optional<Solicitud> leerSolicitud(String institucionId, UUID id) {
		return jdbc.sql(SELECT_SOLICITUD + " WHERE institucion_id = :inst AND id = :id")
			.param("inst", institucionId)
			.param("id", id)
			.query(InscripcionRepository::mapSolicitud)
			.optional();
	}

	Optional<Solicitud> bloquearSolicitud(String institucionId, UUID id) {
		return jdbc.sql(SELECT_SOLICITUD + " WHERE institucion_id = :inst AND id = :id FOR UPDATE")
			.param("inst", institucionId)
			.param("id", id)
			.query(InscripcionRepository::mapSolicitud)
			.optional();
	}

	Optional<UUID> solicitudActiva(String institucionId, String alumnoId, String ofertaId) {
		return jdbc.sql("""
				SELECT id FROM inscripcion_solicitud
				WHERE institucion_id = :inst AND alumno_id = :alumno AND oferta_id = :oferta
				  AND estado = 'CONFIRMADA'""")
			.param("inst", institucionId)
			.param("alumno", alumnoId)
			.param("oferta", ofertaId)
			.query(UUID.class)
			.optional();
	}

	UUID insertarSolicitud(String institucionId, String alumnoId, String ofertaId, String origen, Instant ahora) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				INSERT INTO inscripcion_solicitud
				  (id, institucion_id, alumno_id, oferta_id, estado, origen, creada_at)
				VALUES (:id, :inst, :alumno, :oferta, 'CONFIRMADA', :origen, :ahora)""")
			.param("id", id)
			.param("inst", institucionId)
			.param("alumno", alumnoId)
			.param("oferta", ofertaId)
			.param("origen", origen)
			.param("ahora", odt(ahora))
			.update();
		return id;
	}

	void cancelarSolicitud(String institucionId, UUID id, Instant ahora) {
		int filas = jdbc.sql("""
				UPDATE inscripcion_solicitud SET estado = 'CANCELADA', cancelada_at = :ahora
				WHERE institucion_id = :inst AND id = :id AND estado = 'CONFIRMADA'""")
			.param("ahora", odt(ahora))
			.param("inst", institucionId)
			.param("id", id)
			.update();
		if (filas != 1) {
			throw new IllegalStateException("solicitud no confirmada al cancelar: " + id);
		}
	}

	void reactivarSolicitud(String institucionId, UUID id) {
		int filas = jdbc.sql("""
				UPDATE inscripcion_solicitud SET estado = 'CONFIRMADA', cancelada_at = NULL
				WHERE institucion_id = :inst AND id = :id AND estado = 'CANCELADA'""")
			.param("inst", institucionId)
			.param("id", id)
			.update();
		if (filas != 1) {
			throw new IllegalStateException("solicitud no cancelada al reactivar: " + id);
		}
	}

	List<Solicitud> listarSolicitudes(String institucionId, String alumnoId, int limite, int desplazamiento) {
		return jdbc.sql(SELECT_SOLICITUD + """
				 WHERE institucion_id = :inst AND alumno_id = :alumno
				 ORDER BY creada_at DESC, id
				 LIMIT :limite OFFSET :desplazamiento""")
			.param("inst", institucionId)
			.param("alumno", alumnoId)
			.param("limite", limite)
			.param("desplazamiento", desplazamiento)
			.query(InscripcionRepository::mapSolicitud)
			.list();
	}

	// ---- lista de espera ----

	Optional<Espera> esperaActiva(String institucionId, String ofertaId, String alumnoId) {
		return jdbc.sql(SELECT_ESPERA + """
				 WHERE institucion_id = :inst AND oferta_id = :oferta AND alumno_id = :alumno
				   AND estado = 'ESPERANDO'""")
			.param("inst", institucionId)
			.param("oferta", ofertaId)
			.param("alumno", alumnoId)
			.query(InscripcionRepository::mapEspera)
			.optional();
	}

	long encolar(String institucionId, String ofertaId, String alumnoId, Instant ahora) {
		return jdbc.sql("""
				INSERT INTO inscripcion_lista_espera (institucion_id, oferta_id, alumno_id, estado, creada_at)
				VALUES (:inst, :oferta, :alumno, 'ESPERANDO', :ahora)
				RETURNING id""")
			.param("inst", institucionId)
			.param("oferta", ofertaId)
			.param("alumno", alumnoId)
			.param("ahora", odt(ahora))
			.query(Long.class)
			.single();
	}

	/** Posicion 1-based entre los que siguen esperando. */
	int posicionEspera(String institucionId, String ofertaId, long esperaId) {
		Long anteriores = jdbc.sql("""
				SELECT count(*) FROM inscripcion_lista_espera
				WHERE institucion_id = :inst AND oferta_id = :oferta
				  AND estado = 'ESPERANDO' AND id <= :id""")
			.param("inst", institucionId)
			.param("oferta", ofertaId)
			.param("id", esperaId)
			.query(Long.class)
			.single();
		return Math.toIntExact(anteriores);
	}

	Optional<Espera> primeraEspera(String institucionId, String ofertaId) {
		return jdbc.sql(SELECT_ESPERA + """
				 WHERE institucion_id = :inst AND oferta_id = :oferta AND estado = 'ESPERANDO'
				 ORDER BY id LIMIT 1 FOR UPDATE""")
			.param("inst", institucionId)
			.param("oferta", ofertaId)
			.query(InscripcionRepository::mapEspera)
			.optional();
	}

	Optional<Espera> leerEspera(String institucionId, long id, boolean bloquear) {
		return jdbc.sql(SELECT_ESPERA + " WHERE institucion_id = :inst AND id = :id" + (bloquear ? " FOR UPDATE" : ""))
			.param("inst", institucionId)
			.param("id", id)
			.query(InscripcionRepository::mapEspera)
			.optional();
	}

	List<Espera> esperasActivas(String institucionId, String alumnoId) {
		return jdbc.sql(SELECT_ESPERA + """
				 WHERE institucion_id = :inst AND alumno_id = :alumno AND estado = 'ESPERANDO'
				 ORDER BY id""")
			.param("inst", institucionId)
			.param("alumno", alumnoId)
			.query(InscripcionRepository::mapEspera)
			.list();
	}

	void marcarEspera(String institucionId, long id, String estado) {
		jdbc.sql("""
				UPDATE inscripcion_lista_espera SET estado = :estado
				WHERE institucion_id = :inst AND id = :id""")
			.param("estado", estado)
			.param("inst", institucionId)
			.param("id", id)
			.update();
	}

	// ---- recibos y auditoria ----

	/**
	 * Emite un recibo con numero REC-anio-NNNNNN. La fila de secuencia queda bloqueada hasta el fin de la
	 * transaccion, asi los numeros son consecutivos en orden de confirmacion y un rollback no deja huecos.
	 */
	String insertarRecibo(String institucionId, UUID solicitudId, String alumnoId, String ofertaId, String tipo,
			Instant eventoAt) {
		int anio = eventoAt.atOffset(ZoneOffset.UTC).getYear();
		long secuencia = siguienteSecuenciaRecibo(institucionId, anio);
		String numeroRecibo = String.format("REC-%d-%06d", anio, secuencia);
		String contenido = ReciboInscripcion.contenido(numeroRecibo, tipo, institucionId, alumnoId, ofertaId,
				solicitudId, eventoAt);
		jdbc.sql("""
				INSERT INTO inscripcion_recibo
				  (institucion_id, numero_recibo, solicitud_id, alumno_id, oferta_id, tipo, evento_at, contenido, sha256)
				VALUES (:inst, :numero, :solicitud, :alumno, :oferta, :tipo, :evento, :contenido, :sha)""")
			.param("numero", numeroRecibo)
			.param("inst", institucionId)
			.param("solicitud", solicitudId)
			.param("alumno", alumnoId)
			.param("oferta", ofertaId)
			.param("tipo", tipo)
			.param("evento", odt(eventoAt))
			.param("contenido", contenido)
			.param("sha", ReciboInscripcion.sha256Hex(contenido))
			.update();
		return numeroRecibo;
	}

	/** Incrementa la secuencia (institucion, anio) con bloqueo de fila hasta el commit. */
	private long siguienteSecuenciaRecibo(String institucionId, int anio) {
		return jdbc.sql("""
				INSERT INTO inscripcion_secuencia_recibo (institucion_id, anio, ultimo)
				VALUES (:inst, :anio, 1)
				ON CONFLICT (institucion_id, anio)
				DO UPDATE SET ultimo = inscripcion_secuencia_recibo.ultimo + 1
				RETURNING ultimo""")
			.param("inst", institucionId)
			.param("anio", anio)
			.query(Long.class)
			.single();
	}

	List<Recibo> recibos(String institucionId, UUID solicitudId) {
		return jdbc.sql("""
				SELECT id, numero_recibo, solicitud_id, tipo, evento_at, contenido, sha256
				FROM inscripcion_recibo
				WHERE institucion_id = :inst AND solicitud_id = :solicitud
				ORDER BY id""")
			.param("inst", institucionId)
			.param("solicitud", solicitudId)
			.query((rs, n) -> new Recibo(
					rs.getLong("id"),
					rs.getString("numero_recibo"),
					rs.getObject("solicitud_id", UUID.class),
					rs.getString("tipo"),
					rs.getObject("evento_at", OffsetDateTime.class),
					rs.getString("contenido"),
					rs.getString("sha256").trim()))
			.list();
	}

	void auditar(String institucionId, String actorId, String accion, UUID solicitudId, String ofertaId,
			String detalle) {
		jdbc.sql("""
				INSERT INTO inscripcion_auditoria
				  (institucion_id, actor_id, accion, solicitud_id, oferta_id, detalle)
				VALUES (:inst, :actor, :accion, :solicitud, :oferta, :detalle)""")
			.param("inst", institucionId)
			.param("actor", actorId)
			.param("accion", accion)
			.param("solicitud", solicitudId)
			.param("oferta", ofertaId)
			.param("detalle", detalle)
			.update();
	}

	// ---- mapeo ----

	private static Oferta mapOferta(ResultSet rs, int n) throws SQLException {
		return new Oferta(
				rs.getString("oferta_id"),
				rs.getString("codigo"),
				rs.getString("nombre"),
				rs.getInt("cupo_total"),
				rs.getInt("cupo_ocupado"),
				rs.getBoolean("abierta"),
				rs.getObject("baja_hasta", OffsetDateTime.class),
				rs.getString("carrera_id"));
	}

	private static Solicitud mapSolicitud(ResultSet rs, int n) throws SQLException {
		return new Solicitud(
				rs.getObject("id", UUID.class),
				rs.getString("institucion_id"),
				rs.getString("alumno_id"),
				rs.getString("oferta_id"),
				rs.getString("estado"),
				rs.getString("origen"),
				rs.getObject("creada_at", OffsetDateTime.class),
				rs.getObject("cancelada_at", OffsetDateTime.class));
	}

	private static Espera mapEspera(ResultSet rs, int n) throws SQLException {
		return new Espera(
				rs.getLong("id"),
				rs.getString("institucion_id"),
				rs.getString("oferta_id"),
				rs.getString("alumno_id"),
				rs.getString("estado"));
	}

	private static OffsetDateTime odt(Instant instante) {
		return instante.atOffset(ZoneOffset.UTC);
	}

}
