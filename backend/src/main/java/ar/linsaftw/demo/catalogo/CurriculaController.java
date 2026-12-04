package ar.linsaftw.demo.catalogo;

import ar.linsaftw.demo.catalogo.CatalogoDtos.AgregarCorrelatividadRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CarreraDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CorrelatividadDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearCarreraRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearMateriaRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearPlanRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.EvaluacionCursadaDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.EvaluarCursadaRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.MateriaDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.PlanDto;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Carreras, planes, materias y correlatividades bajo /api/demo/v1/catalogo. */
@RestController
@RequestMapping("/api/demo/v1/catalogo")
public class CurriculaController {

	private final CurriculaService servicio;

	public CurriculaController(CurriculaService servicio) {
		this.servicio = servicio;
	}

	@PostMapping("/carreras")
	public ResponseEntity<CarreraDto> crearCarrera(@Valid @RequestBody CrearCarreraRequest r) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.crearCarrera(r));
	}

	@GetMapping("/carreras")
	public List<CarreraDto> listarCarreras() {
		return servicio.listarCarreras();
	}

	@PostMapping("/carreras/{carreraId}/planes")
	public ResponseEntity<PlanDto> crearPlan(@PathVariable Long carreraId, @Valid @RequestBody CrearPlanRequest r) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.crearPlan(carreraId, r));
	}

	@GetMapping("/carreras/{carreraId}/planes")
	public List<PlanDto> listarPlanes(@PathVariable Long carreraId) {
		return servicio.listarPlanes(carreraId);
	}

	@PostMapping("/planes/{planId}/materias")
	public ResponseEntity<MateriaDto> crearMateria(@PathVariable Long planId,
			@Valid @RequestBody CrearMateriaRequest r) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.crearMateria(planId, r));
	}

	@GetMapping("/planes/{planId}/materias")
	public List<MateriaDto> listarMaterias(@PathVariable Long planId) {
		return servicio.listarMaterias(planId);
	}

	@PostMapping("/planes/{planId}/correlativas")
	public ResponseEntity<CorrelatividadDto> agregarCorrelatividad(@PathVariable Long planId,
			@Valid @RequestBody AgregarCorrelatividadRequest r) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.agregarCorrelatividad(planId, r));
	}

	@GetMapping("/planes/{planId}/correlativas")
	public List<CorrelatividadDto> listarCorrelatividades(@PathVariable Long planId) {
		return servicio.listarCorrelatividades(planId);
	}

	@PostMapping("/planes/{planId}/evaluacion-cursada")
	public EvaluacionCursadaDto evaluarCursada(@PathVariable Long planId,
			@Valid @RequestBody EvaluarCursadaRequest r) {
		return servicio.evaluarCursada(planId, r);
	}
}
