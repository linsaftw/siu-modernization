package ar.linsaftw.demo.notas;

import ar.linsaftw.demo.notas.NotasDtos.ActaComisionRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.ActaRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.ActaSolicitud;
import ar.linsaftw.demo.notas.NotasDtos.CalificacionRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.CorreccionSolicitud;
import ar.linsaftw.demo.notas.NotasDtos.EscalaRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.EscalaSolicitud;
import ar.linsaftw.demo.notas.NotasDtos.HistorialRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.MotivoSolicitud;
import ar.linsaftw.demo.notas.NotasDtos.NotaSolicitud;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** API propia del demo: /api/demo/v1/notas. Nunca bajo /rest/v1 ni /rest/v2. */
@RestController
@RequestMapping("/api/demo/v1/notas")
public class NotasController {

	private final NotasService servicio;

	public NotasController(NotasService servicio) {
		this.servicio = servicio;
	}

	@PostMapping("/escalas")
	public ResponseEntity<EscalaRespuesta> crearEscala(@Valid @RequestBody EscalaSolicitud solicitud,
			Authentication autenticacion) {
		return ResponseEntity.status(HttpStatus.CREATED)
				.body(servicio.crearEscala(actor(autenticacion), solicitud));
	}

	@GetMapping("/escalas")
	public List<EscalaRespuesta> listarEscalas(Authentication autenticacion) {
		return servicio.listarEscalas(actor(autenticacion));
	}

	/** Acta de una comision para la pantalla docente: /notas/comisiones/{comisionId}/acta. */
	@GetMapping("/comisiones/{comisionId}/acta")
	public ActaComisionRespuesta actaDeComision(@PathVariable String comisionId,
			@RequestParam(name = "periodo", required = false) String periodo, Authentication autenticacion) {
		return servicio.actaDeComision(actor(autenticacion), comisionId, periodo);
	}

	@PostMapping("/actas")
	public ResponseEntity<ActaRespuesta> crearActa(@Valid @RequestBody ActaSolicitud solicitud,
			Authentication autenticacion) {
		return ResponseEntity.status(HttpStatus.CREATED)
				.body(servicio.crearActa(actor(autenticacion), solicitud));
	}

	@GetMapping("/actas/{actaId}")
	public ActaRespuesta verActa(@PathVariable UUID actaId, Authentication autenticacion) {
		return servicio.verActa(actor(autenticacion), actaId);
	}

	@PutMapping("/actas/{actaId}/calificaciones/{inscripcionId}")
	public CalificacionRespuesta cargarNota(@PathVariable UUID actaId, @PathVariable String inscripcionId,
			@RequestBody NotaSolicitud solicitud, Authentication autenticacion) {
		return servicio.cargarNota(actor(autenticacion), actaId, inscripcionId, solicitud);
	}

	@PostMapping("/actas/{actaId}/cierre")
	public ActaRespuesta cerrarActa(@PathVariable UUID actaId, Authentication autenticacion) {
		return servicio.cerrarActa(actor(autenticacion), actaId);
	}

	@PostMapping("/actas/{actaId}/reapertura")
	public ActaRespuesta reabrirActa(@PathVariable UUID actaId, @Valid @RequestBody MotivoSolicitud solicitud,
			Authentication autenticacion) {
		return servicio.reabrirActa(actor(autenticacion), actaId, solicitud);
	}

	@PostMapping("/actas/{actaId}/calificaciones/{inscripcionId}/correcciones")
	public CalificacionRespuesta corregirNota(@PathVariable UUID actaId, @PathVariable String inscripcionId,
			@Valid @RequestBody CorreccionSolicitud solicitud, Authentication autenticacion) {
		return servicio.corregirNota(actor(autenticacion), actaId, inscripcionId, solicitud);
	}

	@GetMapping("/actas/{actaId}/historial")
	public List<HistorialRespuesta> verHistorial(@PathVariable UUID actaId, Authentication autenticacion) {
		return servicio.verHistorial(actor(autenticacion), actaId);
	}

	@GetMapping(value = "/actas/{actaId}/exportacion", produces = "text/csv;charset=UTF-8")
	public ResponseEntity<String> exportarActa(@PathVariable UUID actaId,
			@RequestParam(defaultValue = "coma") String decimal, Authentication autenticacion) {
		if (!NotasService.decimalComaValido(decimal)) {
			throw NotasException.de(HttpStatus.BAD_REQUEST, "DECIMAL_INVALIDO", "Use decimal=coma o decimal=punto.");
		}
		String csv = servicio.exportarCsv(actor(autenticacion), actaId, "coma".equals(decimal));
		return ResponseEntity.ok()
				.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"acta-" + actaId + ".csv\"")
				.contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
				.body(csv);
	}

	private static NotasActor actor(Authentication autenticacion) {
		return NotasActor.desde(autenticacion);
	}
}
