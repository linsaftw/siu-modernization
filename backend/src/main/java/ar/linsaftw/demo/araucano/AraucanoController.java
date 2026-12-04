package ar.linsaftw.demo.araucano;

import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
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
 * Autorizacion: pendiente en acceso/comun, ver docs/swarm/araucano-requests.md (mutaciones solo administrador).
 */
@RestController
@RequestMapping("/api/demo/v1/araucano")
class AraucanoController {

	private final AraucanoCatalogoService catalogo;
	private final AraucanoExportService exportacion;
	private final AraucanoFuenteSintetica sintetica;

	AraucanoController(AraucanoCatalogoService catalogo, AraucanoExportService exportacion,
			AraucanoFuenteSintetica sintetica) {
		this.catalogo = catalogo;
		this.exportacion = exportacion;
		this.sintetica = sintetica;
	}

	@GetMapping("/instituciones")
	AraucanoDto.Pagina<AraucanoDto.Institucion> instituciones(@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int limit) {
		return catalogo.instituciones(page, limit);
	}

	@PutMapping("/instituciones/{codigo}")
	AraucanoDto.Institucion guardarInstitucion(@PathVariable String codigo,
			@RequestBody(required = false) AraucanoDto.InstitucionSolicitud body) {
		return catalogo.guardarInstitucion(codigo, body);
	}

	@GetMapping("/titulos")
	AraucanoDto.Pagina<AraucanoDto.Titulo> titulos(@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int limit) {
		return catalogo.titulos(page, limit);
	}

	@PutMapping("/titulos/{codigo}")
	AraucanoDto.Titulo guardarTitulo(@PathVariable String codigo,
			@RequestBody(required = false) AraucanoDto.TituloSolicitud body) {
		return catalogo.guardarTitulo(codigo, body);
	}

	@PostMapping("/periodos/{anio}/exportaciones")
	List<AraucanoDto.Exportacion> exportar(@PathVariable int anio,
			@RequestBody(required = false) AraucanoDto.ExportacionSolicitud body) {
		return exportacion.exportar(anio, body);
	}

	@GetMapping("/exportaciones/{id}")
	AraucanoDto.Exportacion consultarExportacion(@PathVariable long id) {
		return exportacion.consultar(id);
	}

	@GetMapping("/exportaciones/{id}/contenido")
	ResponseEntity<byte[]> contenido(@PathVariable long id) {
		AraucanoExportService.Contenido c = exportacion.contenido(id);
		return ResponseEntity.ok()
				.contentType(MediaType.parseMediaType("text/plain; charset=" + c.codificacion()))
				.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + c.nombre() + "\"")
				.body(c.bytes());
	}

	@PostMapping("/fuente-sintetica/{anio}")
	AraucanoDto.SinteticoResultado sembrar(@PathVariable int anio) {
		return sintetica.sembrar(AraucanoPeriodo.de(anio));
	}

	@DeleteMapping("/fuente-sintetica/{anio}")
	AraucanoDto.Borrado borrar(@PathVariable int anio, @RequestParam(required = false) String confirmar) {
		return sintetica.borrar(AraucanoPeriodo.de(anio), confirmar);
	}
}
