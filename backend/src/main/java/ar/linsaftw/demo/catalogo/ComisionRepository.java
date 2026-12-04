package ar.linsaftw.demo.catalogo;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ComisionRepository extends JpaRepository<Comision, Long> {

	boolean existsByMateriaIdAndPeriodoIdAndCodigo(Long materiaId, Long periodoId, String codigo);

	List<Comision> findByPeriodoIdOrderByMateriaIdAscCodigoAsc(Long periodoId);

	List<Comision> findByPeriodoIdAndMateriaIdOrderByCodigoAsc(Long periodoId, Long materiaId);

	/** Comisiones del docente autenticado: el filtro es por el usuario de la sesion, nunca por parametro. */
	List<Comision> findByDocenteUsuarioOrderByPeriodoIdAscMateriaIdAscCodigoAsc(String docenteUsuario);

	/**
	 * Reserva atomica de un cupo: el UPDATE condicional toma el bloqueo de fila y solo cuenta si queda lugar.
	 * Devuelve 1 si se reservo; 0 si la comision no existe, no esta abierta o no tiene cupo libre.
	 */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query("update Comision c set c.cupoOcupado = c.cupoOcupado + 1 "
			+ "where c.id = :id and c.estado = :abierta and c.cupoOcupado < c.cupoTotal")
	int reservarCupo(@Param("id") Long id, @Param("abierta") Tipos.EstadoComision abierta);

	/** Liberacion atomica: nunca baja el contador por debajo de cero. Devuelve 1 si libero. */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query("update Comision c set c.cupoOcupado = c.cupoOcupado - 1 where c.id = :id and c.cupoOcupado > 0")
	int liberarCupo(@Param("id") Long id);
}
