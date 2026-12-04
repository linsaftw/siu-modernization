package ar.linsaftw.demo.catalogo;

import ar.linsaftw.demo.catalogo.CatalogoDtos.CertificadoDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.EmitirCertificadoRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.VerificacionCertificadoDto;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Certificados demo verificables bajo /api/demo/v1/catalogo/certificados. */
@RestController
@RequestMapping("/api/demo/v1/catalogo/certificados")
public class CertificadoController {

	private final CertificadoService servicio;

	public CertificadoController(CertificadoService servicio) {
		this.servicio = servicio;
	}

	@PostMapping
	public ResponseEntity<CertificadoDto> emitir(@Valid @RequestBody EmitirCertificadoRequest r) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.emitir(r));
	}

	@GetMapping("/{codigo}/verificacion")
	public VerificacionCertificadoDto verificar(@PathVariable String codigo) {
		return servicio.verificar(codigo);
	}
}
