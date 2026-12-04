package ar.linsaftw.demo.simulador;

import ar.linsaftw.demo.simulador.ModeloSimulacion.Resultado;
import ar.linsaftw.demo.simulador.SimuladorApi.ComisionVista;
import ar.linsaftw.demo.simulador.SimuladorApi.CorridaConResultado;
import ar.linsaftw.demo.simulador.SimuladorApi.CorridaVista;
import ar.linsaftw.demo.simulador.SimuladorApi.DocenteVista;
import ar.linsaftw.demo.simulador.SimuladorApi.EscenarioDetalle;
import ar.linsaftw.demo.simulador.SimuladorApi.EscenarioVista;
import ar.linsaftw.demo.simulador.SimuladorApi.RestriccionVista;
import ar.linsaftw.demo.simulador.SimuladorApi.SolicitudAsignacion;
import ar.linsaftw.demo.simulador.SimuladorApi.SolicitudComision;
import ar.linsaftw.demo.simulador.SimuladorApi.SolicitudDocente;
import ar.linsaftw.demo.simulador.SimuladorApi.SolicitudEscenario;
import ar.linsaftw.demo.simulador.SimuladorApi.SolicitudRestriccion;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.util.List;
import java.util.UUID;

/** API propia del simulador W03. Namespace /api/demo/v1, nunca /rest/v1 ni /rest/v2. */
@RestController
@RequestMapping("/api/demo/v1/simulador")
public class SimuladorControlador {

	private static final String BASE = "/api/demo/v1/simulador/escenarios";

	private final SimuladorServicio servicio;

	public SimuladorControlador(SimuladorServicio servicio) {
		this.servicio = servicio;
	}

	@PostMapping("/escenarios")
	public ResponseEntity<EscenarioVista> crearEscenario(@Valid @RequestBody SolicitudEscenario solicitud) {
		EscenarioVista creado = servicio.crearEscenario(solicitud);
		return ResponseEntity.created(URI.create(BASE + "/" + creado.id())).body(creado);
	}

	@GetMapping("/escenarios")
	public List<EscenarioVista> listarEscenarios(@RequestParam(required = false) String institucion,
			@RequestParam(required = false) String periodo) {
		return servicio.listarEscenarios(institucion, periodo);
	}

	@GetMapping("/escenarios/{id}")
	public EscenarioDetalle detalle(@PathVariable UUID id) {
		return servicio.detalle(id);
	}

	@PostMapping("/escenarios/{id}/docentes")
	public ResponseEntity<DocenteVista> agregarDocente(@PathVariable UUID id,
			@Valid @RequestBody SolicitudDocente solicitud) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.agregarDocente(id, solicitud));
	}

	@PostMapping("/escenarios/{id}/comisiones")
	public ResponseEntity<ComisionVista> agregarComision(@PathVariable UUID id,
			@Valid @RequestBody SolicitudComision solicitud) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.agregarComision(id, solicitud));
	}

	@PutMapping("/escenarios/{id}/comisiones/{comisionId}/docente")
	public ComisionVista asignarDocente(@PathVariable UUID id, @PathVariable UUID comisionId,
			@Valid @RequestBody SolicitudAsignacion solicitud) {
		return servicio.asignarDocente(id, comisionId, solicitud);
	}

	@PostMapping("/escenarios/{id}/restricciones")
	public ResponseEntity<RestriccionVista> agregarRestriccion(@PathVariable UUID id,
			@Valid @RequestBody SolicitudRestriccion solicitud) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.agregarRestriccion(id, solicitud));
	}

	/** Calculo en vivo, sin persistir. */
	@GetMapping("/escenarios/{id}/resultado")
	public Resultado resultado(@PathVariable UUID id) {
		return servicio.resultadoVivo(id);
	}

	/** Calculo persistido como corrida reproducible. */
	@PostMapping("/escenarios/{id}/corridas")
	public ResponseEntity<CorridaConResultado> calcular(@PathVariable UUID id) {
		return ResponseEntity.status(HttpStatus.CREATED).body(servicio.calcularYGuardar(id));
	}

	@GetMapping("/escenarios/{id}/corridas")
	public List<CorridaVista> corridas(@PathVariable UUID id) {
		return servicio.listarCorridas(id);
	}
}
