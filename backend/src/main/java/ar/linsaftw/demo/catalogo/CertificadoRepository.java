package ar.linsaftw.demo.catalogo;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CertificadoRepository extends JpaRepository<Certificado, Long> {

	Optional<Certificado> findByCodigoVerificacion(String codigoVerificacion);

	boolean existsByCodigoVerificacion(String codigoVerificacion);
}
