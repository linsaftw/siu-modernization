package ar.linsaftw.demo.notas;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Repositorios del modulo notas. Todas las consultas filtran por institucion (tenant). */
final class NotasRepositorios {

	private NotasRepositorios() {
	}
}

interface EscalaNotaRepository extends JpaRepository<EscalaNota, UUID> {

	Optional<EscalaNota> findByIdAndInstitucionId(UUID id, UUID institucionId);

	List<EscalaNota> findByInstitucionIdOrderByNombreAsc(UUID institucionId);

	boolean existsByInstitucionIdAndNombre(UUID institucionId, String nombre);
}

interface ActaRepository extends JpaRepository<Acta, UUID> {

	Optional<Acta> findByIdAndInstitucionId(UUID id, UUID institucionId);

	boolean existsByInstitucionIdAndComisionIdAndPeriodo(UUID institucionId, String comisionId, String periodo);

	/** Actas de una comision, la mas reciente primero (la vista por comision toma la primera). */
	List<Acta> findByInstitucionIdAndComisionIdOrderByCreadaEnDesc(UUID institucionId, String comisionId);

	List<Acta> findByInstitucionIdAndComisionIdAndPeriodoOrderByCreadaEnDesc(UUID institucionId, String comisionId,
			String periodo);

	/** Bloqueo pesimista de fila: serializa cargas, cierres y correcciones sobre la misma acta. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select a from Acta a where a.id = :id and a.institucionId = :institucionId")
	Optional<Acta> bloquearPorId(@Param("id") UUID id, @Param("institucionId") UUID institucionId);
}

interface CalificacionRepository extends JpaRepository<Calificacion, UUID> {

	List<Calificacion> findByActaIdAndInstitucionIdOrderByInscripcionIdAsc(UUID actaId, UUID institucionId);

	Optional<Calificacion> findByActaIdAndInstitucionIdAndInscripcionId(UUID actaId, UUID institucionId,
			String inscripcionId);

	long countByActaIdAndInstitucionIdAndValorIsNullAndAusenteFalse(UUID actaId, UUID institucionId);
}

interface HistorialRepository extends JpaRepository<HistorialEntrada, Long> {

	List<HistorialEntrada> findByActaIdAndInstitucionIdOrderByOcurridoEnAscIdAsc(UUID actaId, UUID institucionId);
}
