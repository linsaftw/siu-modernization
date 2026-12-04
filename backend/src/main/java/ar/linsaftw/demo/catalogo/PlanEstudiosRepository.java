package ar.linsaftw.demo.catalogo;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlanEstudiosRepository extends JpaRepository<PlanEstudios, Long> {

	boolean existsByCarreraIdAndCodigo(Long carreraId, String codigo);

	List<PlanEstudios> findByCarreraIdOrderByCodigoAsc(Long carreraId);
}
