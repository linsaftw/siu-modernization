package ar.linsaftw.demo.catalogo;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CarreraRepository extends JpaRepository<Carrera, Long> {

	boolean existsByInstitucionCodigoAndCodigo(String institucionCodigo, String codigo);

	List<Carrera> findByInstitucionCodigoOrderByCodigoAsc(String institucionCodigo);
}
