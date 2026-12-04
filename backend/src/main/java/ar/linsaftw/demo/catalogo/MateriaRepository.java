package ar.linsaftw.demo.catalogo;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MateriaRepository extends JpaRepository<Materia, Long> {

	boolean existsByPlanIdAndCodigo(Long planId, String codigo);

	Optional<Materia> findByIdAndPlanId(Long id, Long planId);

	List<Materia> findByPlanIdOrderByAnioAscCodigoAsc(Long planId);
}
