package ar.linsaftw.demo.catalogo;

import ar.linsaftw.demo.catalogo.CatalogoDtos.ComisionDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.ComisionesDocenteRespuesta;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearComisionRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearPeriodoRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.PeriodoDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.TurnoDto;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Periodos, turnos, comisiones y cupos bajo /api/demo/v1/catalogo. */
@RestController
@RequestMapping("/api/demo/v1/catalogo")
public class OfertaController {

	static final String ROL_DOCENTE = "ROLE_DOCENTE";

	private final OfertaService servicio;

	public OfertaController(OfertaService servicio) {
		this.servicio = servicio;
	}

	@GetMapping("/turnos")
	public List<TurnoDto> listarTurnos() {
		return servicio.listarTurnos();
	}

	@PostMapping("/periodos")
	public ResponseEntity<PeriodoDto> crearPeriodo(@Valid @RequestBody CrearPeriodoRequest r) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.crearPeriodo(r));
	}

	@GetMapping("/periodos")
	public List<PeriodoDto> listarPeriodos() {
		return servicio.listarPeriodos();
	}

	@PostMapping("/materias/{materiaId}/periodos/{periodoId}/comisiones")
	public ResponseEntity<ComisionDto> crearComision(@PathVariable Long materiaId, @PathVariable Long periodoId,
			@Valid @RequestBody CrearComisionRequest r) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.crearComision(materiaId, periodoId, r));
	}

	@GetMapping("/periodos/{periodoId}/comisiones")
	public List<ComisionDto> listarComisiones(@PathVariable Long periodoId,
			@RequestParam(name = "materiaId", required = false) Long materiaId) {
		return servicio.listarComisiones(periodoId, materiaId);
	}

	@GetMapping("/comisiones/{id}")
	public ComisionDto obtenerComision(@PathVariable Long id) {
		return servicio.obtenerComision(id);
	}

	@PostMapping("/comisiones/{id}/cupo/reservas")
	public ComisionDto reservarCupo(@PathVariable Long id) {
		return servicio.reservarCupo(id);
	}

	@PostMapping("/comisiones/{id}/cupo/liberaciones")
	public ComisionDto liberarCupo(@PathVariable Long id) {
		return servicio.liberarCupo(id);
	}

	/** Oferta del docente autenticado (rol ROLE_DOCENTE). El filtro sale de la sesion, no de la URL. */
	@GetMapping("/docentes/me/comisiones")
	public ComisionesDocenteRespuesta comisionesDeDocente(Authentication autenticacion) {
		boolean docente = autenticacion != null && autenticacion.getAuthorities().stream()
				.map(GrantedAuthority::getAuthority)
				.anyMatch(ROL_DOCENTE::equals);
		if (!docente) {
			throw CatalogoException.prohibido("Solo un docente puede consultar sus comisiones.");
		}
		return new ComisionesDocenteRespuesta(servicio.comisionesDeDocente(autenticacion.getName()));
	}
}
