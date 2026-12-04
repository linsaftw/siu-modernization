package ar.linsaftw.demo.inscripcion;

import ar.linsaftw.demo.inscripcion.InscripcionDtos.EsperaDto;
import ar.linsaftw.demo.inscripcion.InscripcionDtos.InscripcionRequest;
import ar.linsaftw.demo.inscripcion.InscripcionDtos.InscripcionRespuesta;
import ar.linsaftw.demo.inscripcion.InscripcionDtos.OfertaDto;
import ar.linsaftw.demo.inscripcion.InscripcionDtos.ReciboDto;
import ar.linsaftw.demo.inscripcion.InscripcionDtos.SolicitudDto;
import ar.linsaftw.demo.inscripcion.InscripcionService.Resultado;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** API del alumno para inscripciones. El tenant y el alumno salen de la sesion autenticada. */
@RestController
@RequestMapping("/api/demo/v1/inscripcion")
public class InscripcionController {

	private static final String BASE = "/api/demo/v1/inscripcion";
	private static final Pattern CLAVE_IDEMPOTENCIA = Pattern.compile("[A-Za-z0-9._:-]{1,128}");
	private static final int TAMANO_MAXIMO = 100;
	private static final int PAGINA_MAXIMA = 10_000;

	private final InscripcionService servicio;
	private final ProveedorIdentidadAlumno proveedor;

	public InscripcionController(InscripcionService servicio, ProveedorIdentidadAlumno proveedor) {
		this.servicio = servicio;
		this.proveedor = proveedor;
	}

	@GetMapping("/ofertas")
	public List<OfertaDto> ofertas(Authentication auth, @RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size,
			@RequestParam(name = "carreraId", required = false) String carreraId) {
		IdentidadAlumno quien = identidad(auth);
		String carrera = carreraId == null || carreraId.isBlank() ? null : carreraId.trim();
		return servicio.ofertas(quien, carrera, pagina(page), tamano(size)).stream().map(OfertaDto::de).toList();
	}

	/**
	 * Inscribe al alumno. Idempotency-Key obligatorio: el mismo cuerpo con la misma clave devuelve
	 * el mismo resultado (marcado con Idempotent-Replayed); un cuerpo distinto responde 422.
	 * 201 = cupo confirmado; 202 = sin cupo, queda en lista de espera.
	 */
	@PostMapping("/solicitudes")
	public ResponseEntity<InscripcionRespuesta> inscribir(Authentication auth,
			@RequestHeader(value = "Idempotency-Key", required = false) String clave,
			@Valid @RequestBody InscripcionRequest cuerpo) {
		IdentidadAlumno quien = identidad(auth);
		if (clave == null || !CLAVE_IDEMPOTENCIA.matcher(clave).matches()) {
			throw new InscripcionException(HttpStatus.BAD_REQUEST, "idempotency_key_invalida",
					"Idempotency-Key es obligatorio: 1 a 128 caracteres A-Z, a-z, 0-9, '.', '_', ':', '-'.");
		}
		String carrera = cuerpo.carreraId() == null || cuerpo.carreraId().isBlank() ? null : cuerpo.carreraId().trim();
		Resultado resultado = servicio.inscribir(quien, cuerpo.ofertaId().trim(), carrera, clave);
		ResponseEntity.BodyBuilder respuesta = ResponseEntity.status(resultado.httpStatus());
		if (resultado.reproducido()) {
			respuesta.header("Idempotent-Replayed", "true");
		}
		if (resultado.solicitudId() != null) {
			respuesta.location(URI.create(BASE + "/solicitudes/" + resultado.solicitudId()));
		}
		return respuesta.body(InscripcionRespuesta.de(resultado));
	}

	@GetMapping("/solicitudes")
	public List<SolicitudDto> historial(Authentication auth, @RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size) {
		IdentidadAlumno quien = identidad(auth);
		return servicio.historial(quien, pagina(page), tamano(size)).stream().map(SolicitudDto::de).toList();
	}

	@PostMapping("/solicitudes/{id}/cancelacion")
	public SolicitudDto cancelar(Authentication auth, @PathVariable UUID id) {
		return SolicitudDto.de(servicio.cancelar(identidad(auth), id));
	}

	@PostMapping("/solicitudes/{id}/reactivacion")
	public SolicitudDto reactivar(Authentication auth, @PathVariable UUID id) {
		return SolicitudDto.de(servicio.reactivar(identidad(auth), id));
	}

	@GetMapping("/solicitudes/{id}/recibos")
	public List<ReciboDto> recibos(Authentication auth, @PathVariable UUID id) {
		return servicio.recibos(identidad(auth), id).stream().map(ReciboDto::de).toList();
	}

	@GetMapping("/lista-espera")
	public List<EsperaDto> listaDeEspera(Authentication auth) {
		return servicio.listaDeEspera(identidad(auth)).stream().map(EsperaDto::de).toList();
	}

	@DeleteMapping("/lista-espera/{id}")
	public ResponseEntity<Void> bajaDeListaEspera(Authentication auth, @PathVariable long id) {
		servicio.bajaDeListaEspera(identidad(auth), id);
		return ResponseEntity.noContent().build();
	}

	/** Identidad del alumno: el principal ya implementa IdentidadAlumno, o se resuelve desde la sesion (acceso). */
	private IdentidadAlumno identidad(Authentication auth) {
		Object principal = auth == null ? null : auth.getPrincipal();
		if (principal instanceof IdentidadAlumno quien) {
			return quien;
		}
		return proveedor.desde(principal).orElseThrow(() -> new InscripcionException(HttpStatus.UNAUTHORIZED,
				"sin_identidad_alumno", "La sesion no corresponde a un alumno autenticado."));
	}

	private static int pagina(int page) {
		if (page < 0 || page > PAGINA_MAXIMA) {
			throw new InscripcionException(HttpStatus.BAD_REQUEST, "pagina_invalida",
					"page debe estar entre 0 y " + PAGINA_MAXIMA + ".");
		}
		return page;
	}

	private static int tamano(int size) {
		if (size < 1 || size > TAMANO_MAXIMO) {
			throw new InscripcionException(HttpStatus.BAD_REQUEST, "tamano_pagina_invalido",
					"size debe estar entre 1 y " + TAMANO_MAXIMO + ".");
		}
		return size;
	}

}
