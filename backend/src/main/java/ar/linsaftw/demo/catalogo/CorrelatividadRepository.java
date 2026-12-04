package ar.linsaftw.demo.catalogo;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CorrelatividadRepository extends JpaRepository<Correlatividad, Long> {

	boolean existsByMateriaIdAndRequiereMateriaId(Long materiaId, Long requiereMateriaId);

	List<Correlatividad> findByMateriaIdOrderByIdAsc(Long materiaId);

	/** Aristas de correlatividad de todas las materias de un plan (para validar ciclos y evaluar cursadas). */
	@Query("select c from Correlatividad c, Materia m where c.materiaId = m.id and m.planId = :planId order by c.id")
	List<Correlatividad> findByPlanId(@Param("planId") Long planId);
}
