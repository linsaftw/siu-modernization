package ar.linsaftw.demo.catalogo;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PeriodoLectivoRepository extends JpaRepository<PeriodoLectivo, Long> {

	boolean existsByCodigo(String codigo);

	List<PeriodoLectivo> findAllByOrderByCodigoAsc();
}
