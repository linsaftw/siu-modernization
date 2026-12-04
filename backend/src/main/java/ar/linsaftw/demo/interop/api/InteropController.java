package ar.linsaftw.demo.interop.api;

import ar.linsaftw.demo.interop.adaptadores.ConsultaOrigen;
import ar.linsaftw.demo.interop.adaptadores.RegistroOrigen;
import ar.linsaftw.demo.interop.dominio.FuenteOrigen;
import ar.linsaftw.demo.interop.dominio.TipoRegistro;
import ar.linsaftw.demo.interop.servicio.AgregadoService;
import ar.linsaftw.demo.interop.servicio.IngestaService;
import ar.linsaftw.demo.interop.servicio.IngestaService.EntidadResumen;
import ar.linsaftw.demo.interop.servicio.IngestaService.LoteResumen;
import ar.linsaftw.demo.interop.servicio.IngestaService.RegistroCuarentena;
import ar.linsaftw.demo.interop.servicio.IngestaService.ResultadoLote;
import ar.linsaftw.demo.interop.servicio.IngestaService.ResultadoReproceso;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import ar.linsaftw.demo.interop.servicio.AgregadoService.Agregado;

/**
 * API del modulo interop bajo /api/demo/v1/interop. Solo datos sinteticos.
 * La autorizacion por rol (analista/administrador) la aporta el modulo acceso; ver docs/swarm/interop-requests.md.
 */
@RestController
@RequestMapping("/api/demo/v1/interop")
public class InteropController {

	private static final String PATRON_INSTITUCION = "[0-9]{4,8}";

	private final IngestaService ingesta;
	private final AgregadoService agregados;
	private final boolean cargasManualesHabilitadas;

	public InteropController(IngestaService ingesta, AgregadoService agregados,
			@Value("${interop.cargas-manuales.habilitadas:false}") boolean cargasManualesHabilitadas) {
		this.ingesta = ingesta;
		this.agregados = agregados;
		this.cargasManualesHabilitadas = cargasManualesHabilitadas;
	}

	public record FuenteDto(String codigo, List<String> tipos, String conectorReal) {
	}

	@GetMapping("/fuentes")
	public List<FuenteDto> fuentes() {
		return java.util.Arrays.stream(FuenteOrigen.values())
				.map(f -> new FuenteDto(f.name(), f.tipos().stream().map(Enum::name).toList(), "DESHABILITADO"))
				.toList();
	}

	public record SinteticoRequest(
			@NotBlank String fuente,
			@NotBlank @Pattern(regexp = PATRON_INSTITUCION) String institucion,
			@Min(2000) @Max(2100) int periodo,
			@Min(1) @Max(5000) int cantidad,
			Long semilla) {
	}

	@PostMapping("/lotes/sinteticos")
	public ResponseEntity<LoteRespuesta> ingerirSintetico(@Valid @RequestBody SinteticoRequest req) {
		FuenteOrigen fuente = fuente(req.fuente());
		long semilla = req.semilla() == null ? 2027L : req.semilla();
		ResultadoLote r = ingesta.ingerirSintetico(fuente,
				new ConsultaOrigen(req.institucion(), req.periodo(), req.cantidad(), semilla));
		return respuestaLote(r);
	}

	public record RegistroDto(@NotNull TipoRegistro tipo, @Min(1) int linea, @NotNull Map<String, String> campos) {
	}

	public record CargaRequest(
			@NotBlank String fuente,
			@NotBlank @Pattern(regexp = PATRON_INSTITUCION) String institucion,
			@Min(2000) @Max(2100) int periodo,
			@NotNull @Size(min = 1, max = IngestaService.MAX_REGISTROS_POR_LOTE) List<@Valid RegistroDto> registros) {
	}

	/** Carga manual de registros de prueba. Deshabilitada por defecto (interop.cargas-manuales.habilitadas=false). */
	@PostMapping("/lotes")
	public ResponseEntity<LoteRespuesta> cargar(@Valid @RequestBody CargaRequest req) {
		if (!cargasManualesHabilitadas) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "carga manual deshabilitada por configuracion");
		}
		FuenteOrigen fuente = fuente(req.fuente());
		List<RegistroOrigen> registros = req.registros().stream()
				.map(d -> new RegistroOrigen(fuente, d.tipo(), d.linea(), d.campos()))
				.toList();
		return respuestaLote(ingesta.ingerir(fuente, req.institucion(), req.periodo(), true, registros));
	}

	public record LoteRespuesta(boolean yaRecibido, LoteResumen lote) {
	}

	@GetMapping("/lotes/{id}")
	public LoteResumen lote(@PathVariable long id) {
		return ingesta.leerLote(id);
	}

	@GetMapping("/lotes/{id}/quarantine")
	public List<RegistroCuarentena> cuarentena(@PathVariable long id) {
		return ingesta.cuarentena(id);
	}

	@PostMapping("/lotes/{id}/replay")
	public ResultadoReproceso reproceso(@PathVariable long id) {
		return ingesta.reprocesar(id);
	}

	@GetMapping("/entidades/{id}/linaje")
	public EntidadResumen linaje(@PathVariable long id) {
		return ingesta.leerEntidad(id);
	}

	@GetMapping("/agregados")
	public Agregado agregados(
			@RequestParam @Pattern(regexp = PATRON_INSTITUCION) String institucion,
			@RequestParam @Min(2000) @Max(2100) int periodo) {
		return agregados.resumen(institucion, periodo);
	}

	private static FuenteOrigen fuente(String codigo) {
		try {
			return FuenteOrigen.valueOf(codigo);
		} catch (IllegalArgumentException e) {
			throw new IllegalArgumentException("fuente desconocida: " + codigo);
		}
	}

	private static ResponseEntity<LoteRespuesta> respuestaLote(ResultadoLote r) {
		return ResponseEntity.status(r.yaRecibido() ? HttpStatus.OK : HttpStatus.CREATED)
				.body(new LoteRespuesta(r.yaRecibido(), r.lote()));
	}

	@ExceptionHandler(IllegalArgumentException.class)
	ResponseEntity<Map<String, String>> entradaInvalida(IllegalArgumentException e) {
		return ResponseEntity.badRequest().body(Map.of("error", "entrada_invalida", "detalle", String.valueOf(e.getMessage())));
	}

	@ExceptionHandler(NoSuchElementException.class)
	ResponseEntity<Map<String, String>> noEncontrado(NoSuchElementException e) {
		return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "no_encontrado", "detalle", String.valueOf(e.getMessage())));
	}
}
