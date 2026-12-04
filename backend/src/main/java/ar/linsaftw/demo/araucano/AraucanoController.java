package ar.linsaftw.demo.araucano;

import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * API propia de A01 (/api/demo/v1/araucano). Nunca bajo /rest/v1 o /rest/v2.
 * Autorizacion: lectura para administrador o analista; mutaciones solo administrador. Las exportaciones y la
 * fuente sintetica son del tenant de la sesion (acc_institucion.codigo): un parametro institucion distinto responde 403.
 * El catalogo de instituciones y titulos tambien es del tenant de la sesion (V602): nunca se lee ni escribe otro tenant.
 */
@RestController
@RequestMapping("/api/demo/v1/araucano")
class AraucanoController {

	private final AraucanoCatalogoService catalogo;
	private final AraucanoExportService exportacion;
	private final AraucanoFuenteSintetica sintetica;
	private final AraucanoSesion sesion;

	AraucanoController(AraucanoCatalogoService catalogo, AraucanoExportService exportacion,
			AraucanoFuenteSintetica sintetica, AraucanoSesion sesion) {
		this.catalogo = catalogo;
		this.exportacion = exportacion;
		this.sintetica = sintetica;
		this.sesion = sesion;
	}

	@GetMapping("/instituciones")
	AraucanoDto.Pagina<AraucanoDto.Institucion> instituciones(@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int limit, Authentication auth) {
		sesion.exigirLectura(auth);
		return catalogo.instituciones(sesion.institucion(auth), page, limit);
	}

	@PutMapping("/instituciones/{codigo}")
	AraucanoDto.Institucion guardarInstitucion(@PathVariable String codigo,
			@RequestBody(required = false) AraucanoDto.InstitucionSolicitud body, Authentication auth) {
		sesion.exigirEscritura(auth);
		return catalogo.guardarInstitucion(sesion.institucion(auth), codigo, body);
	}

	@GetMapping("/titulos")
	AraucanoDto.Pagina<AraucanoDto.Titulo> titulos(@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int limit, Authentication auth) {
		sesion.exigirLectura(auth);
		return catalogo.titulos(sesion.institucion(auth), page, limit);
	}

	@PutMapping("/titulos/{codigo}")
	AraucanoDto.Titulo guardarTitulo(@PathVariable String codigo,
			@RequestBody(required = false) AraucanoDto.TituloSolicitud body, Authentication auth) {
		sesion.exigirEscritura(auth);
		return catalogo.guardarTitulo(sesion.institucion(auth), codigo, body);
	}

	@PostMapping("/periodos/{anio}/exportaciones")
	List<AraucanoDto.Exportacion> exportar(@PathVariable int anio,
			@RequestBody(required = false) AraucanoDto.ExportacionSolicitud body, Authentication auth) {
		sesion.exigirEscritura(auth);
		String propia = sesion.institucion(auth);
		AraucanoSesion.exigirCoincide(body == null ? null : body.institucion(), propia);
		return exportacion.exportar(propia, anio, body);
	}

	@GetMapping("/exportaciones/{id}")
	AraucanoDto.Exportacion consultarExportacion(@PathVariable long id, Authentication auth) {
		sesion.exigirLectura(auth);
		return exportacion.consultar(sesion.institucion(auth), id);
	}

	@GetMapping("/exportaciones/{id}/contenido")
	ResponseEntity<byte[]> contenido(@PathVariable long id, Authentication auth) {
		sesion.exigirLectura(auth);
		AraucanoExportService.Contenido c = exportacion.contenido(sesion.institucion(auth), id);
		return ResponseEntity.ok()
				.contentType(MediaType.parseMediaType("text/plain; charset=" + c.codificacion()))
				.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + c.nombre() + "\"")
				.body(c.bytes());
	}

	@PostMapping("/fuente-sintetica/{anio}")
	AraucanoDto.SinteticoResultado sembrar(@PathVariable int anio,
			@RequestParam(required = false) String institucion, Authentication auth) {
		sesion.exigirEscritura(auth);
		String propia = sesion.institucion(auth);
		AraucanoSesion.exigirCoincide(institucion, propia);
		return sintetica.sembrar(propia, AraucanoPeriodo.de(anio));
	}

	@DeleteMapping("/fuente-sintetica/{anio}")
	AraucanoDto.Borrado borrar(@PathVariable int anio, @RequestParam(required = false) String confirmar,
			@RequestParam(required = false) String institucion, Authentication auth) {
		sesion.exigirEscritura(auth);
		String propia = sesion.institucion(auth);
		AraucanoSesion.exigirCoincide(institucion, propia);
		return sintetica.borrar(propia, AraucanoPeriodo.de(anio), confirmar);
	}
}
