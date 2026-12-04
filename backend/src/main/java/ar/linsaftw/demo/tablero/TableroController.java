package ar.linsaftw.demo.tablero;

import ar.linsaftw.demo.acceso.AutoridadesAcceso;
import ar.linsaftw.demo.tablero.TableroDtos.AgregadosRespuesta;
import ar.linsaftw.demo.tablero.TableroDtos.Diccionario;
import ar.linsaftw.demo.tablero.TableroDtos.Filtros;
import ar.linsaftw.demo.tablero.TableroDtos.Respuesta;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * API del tablero de gestion (W02), namespace propio /api/demo/v1/tablero.
 * Solo analista o administrador leen agregados. El diccionario es publico para usuarios autenticados.
 * La institucion de consulta es siempre la de la sesion (autoridad INSTITUCION_&lt;id&gt;): un parametro
 * {@code institucion} distinto del tenant de la sesion responde 403 y nunca cruza datos entre instituciones.
 */
@RestController
@RequestMapping("/api/demo/v1/tablero")
class TableroController {

	private static final Set<String> ROLES_LECTURA = Set.of("ROLE_ANALISTA", "ROLE_ADMIN");
	private static final Pattern CODIGO = Pattern.compile("[A-Za-z0-9._-]{1,32}");
	private static final Pattern PERIODO = Pattern.compile("\\d{4}-[12]");

	private final TableroService servicio;
	private final int k;

	TableroController(TableroService servicio) {
		this.servicio = servicio;
		this.k = servicio.k();
	}

	@GetMapping("/diccionario")
	Diccionario diccionario(@RequestParam(name = "indicador", required = false) String indicador) {
		Diccionario completo = TableroDiccionario.completo(k);
		if (indicador == null) {
			return completo;
		}
		Indicador ind = resolver(indicador);
		return new Diccionario(completo.kMinimoNormativo(), completo.kActual(), completo.reglaSupresion(),
				TableroDiccionario.de(ind));
	}

	/**
	 * Agregados de retencion por carrera para W02: GET /tablero/agregados?periodo&carrera[&institucion].
	 * El periodo es obligatorio. Grupos con poblacion menor que k vienen suprimidos (sin cifras).
	 */
	@GetMapping("/agregados")
	AgregadosRespuesta agregados(
			@RequestParam(name = "institucion", required = false) String institucion,
			@RequestParam(name = "periodo") String periodo,
			@RequestParam(name = "carrera", required = false) String carrera,
			Authentication auth) {
		exigirLectura(auth);
		if (periodo == null) {
			throw badRequest("periodo es obligatorio para agregados");
		}
		Filtros f = validar(Indicador.RETENCION, institucionSesion(institucion, auth), periodo, carrera, null, null);
		return new AgregadosRespuesta(servicio.agregados(f.institucion(), f.periodo(), f.carrera()));
	}

	@GetMapping("/{indicador}")
	Respuesta consultar(@PathVariable("indicador") String indicador,
			@RequestParam(name = "institucion", required = false) String institucion,
			@RequestParam(name = "periodo", required = false) String periodo,
			@RequestParam(name = "carrera", required = false) String carrera,
			@RequestParam(name = "turno", required = false) String turno,
			@RequestParam(name = "cohorte", required = false) String cohorte,
			Authentication auth) {
		exigirLectura(auth);
		Indicador ind = resolver(indicador);
		return servicio.consultar(ind, validar(ind, institucionSesion(institucion, auth), periodo, carrera, turno, cohorte));
	}

	@GetMapping("/{indicador}/export.csv")
	ResponseEntity<String> exportar(@PathVariable("indicador") String indicador,
			@RequestParam(name = "institucion", required = false) String institucion,
			@RequestParam(name = "periodo", required = false) String periodo,
			@RequestParam(name = "carrera", required = false) String carrera,
			@RequestParam(name = "turno", required = false) String turno,
			@RequestParam(name = "cohorte", required = false) String cohorte,
			Authentication auth) {
		exigirLectura(auth);
		Indicador ind = resolver(indicador);
		String inst = institucionSesion(institucion, auth);
		Respuesta respuesta = servicio.consultar(ind, validar(ind, inst, periodo, carrera, turno, cohorte));
		String nombre = "tablero-" + ind.codigo() + "-" + inst + "-" + (periodo == null ? "todos" : periodo) + ".csv";
		return ResponseEntity.ok()
				.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + nombre + "\"")
				.contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
				.body(TableroCsv.generar(respuesta));
	}

	private static Indicador resolver(String codigo) {
		return Indicador.desde(codigo).orElseThrow(() -> new ResponseStatusException(
				HttpStatus.NOT_FOUND, "indicador desconocido; use oferta, retencion, cobertura o dedicaciones"));
	}

	private static void exigirLectura(Authentication auth) {
		if (auth == null || auth.getAuthorities().stream()
				.map(GrantedAuthority::getAuthority)
				.noneMatch(ROLES_LECTURA::contains)) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "se requiere rol analista o administrador");
		}
	}

	/**
	 * Institucion efectiva: la de la sesion. Si el cliente la envia y no coincide, 403 (sin datos de otra institucion).
	 */
	private String institucionSesion(String solicitada, Authentication auth) {
		String propia = institucionDeSesion(auth);
		if (solicitada != null && !solicitada.equals(propia)) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "la institucion solicitada no pertenece a la sesion");
		}
		return propia;
	}

	private String institucionDeSesion(Authentication auth) {
		Long id = null;
		for (GrantedAuthority autoridad : auth.getAuthorities()) {
			String valor = autoridad.getAuthority();
			if (valor.startsWith(AutoridadesAcceso.PREFIJO_INSTITUCION)) {
				if (id != null) {
					throw sinInstitucion();
				}
				try {
					id = Long.parseLong(valor.substring(AutoridadesAcceso.PREFIJO_INSTITUCION.length()));
				} catch (NumberFormatException e) {
					throw sinInstitucion();
				}
			}
		}
		if (id == null) {
			throw sinInstitucion();
		}
		return servicio.codigoInstitucion(id).orElseThrow(TableroController::sinInstitucion);
	}

	private static ResponseStatusException sinInstitucion() {
		return new ResponseStatusException(HttpStatus.FORBIDDEN, "la sesion no tiene institucion asignada");
	}

	/**
	 * Valida parametros y rechaza los que no aplican al indicador, para que un filtro ignorado
	 * no induzca a error al consumidor.
	 */
	static Filtros validar(Indicador ind, String institucion, String periodo, String carrera,
			String turno, String cohorte) {
		if (institucion == null || !CODIGO.matcher(institucion).matches()) {
			throw badRequest("institucion es obligatoria y debe ser un codigo de hasta 32 caracteres");
		}
		if (periodo != null && !PERIODO.matcher(periodo).matches()) {
			throw badRequest("periodo debe tener formato AAAA-N, por ejemplo 2027-1");
		}
		boolean periodoObligatorio = ind != Indicador.RETENCION;
		if (periodoObligatorio && periodo == null) {
			throw badRequest("periodo es obligatorio para " + ind.codigo());
		}
		validarCodigo("carrera", carrera);
		validarCodigo("turno", turno);
		validarCodigo("cohorte", cohorte);
		if (cohorte != null && !PERIODO.matcher(cohorte).matches()) {
			throw badRequest("cohorte debe tener formato AAAA-N");
		}
		return switch (ind) {
			case OFERTA -> new Filtros(institucion, periodo, carrera, turno, null);
			case RETENCION -> {
				rechazarNoAplica("turno", turno);
				yield new Filtros(institucion, periodo, carrera, null, cohorte);
			}
			case COBERTURA -> {
				rechazarNoAplica("turno", turno);
				rechazarNoAplica("cohorte", cohorte);
				yield new Filtros(institucion, periodo, carrera, null, null);
			}
			case DEDICACIONES -> {
				rechazarNoAplica("carrera", carrera);
				rechazarNoAplica("turno", turno);
				rechazarNoAplica("cohorte", cohorte);
				yield new Filtros(institucion, periodo, null, null, null);
			}
		};
	}

	private static void validarCodigo(String nombre, String valor) {
		if (valor != null && !CODIGO.matcher(valor).matches()) {
			throw badRequest(nombre + " debe ser un codigo de hasta 32 caracteres");
		}
	}

	private static void rechazarNoAplica(String nombre, String valor) {
		if (valor != null) {
			throw badRequest("el filtro " + nombre + " no aplica a este indicador");
		}
	}

	private static ResponseStatusException badRequest(String detalle) {
		return new ResponseStatusException(HttpStatus.BAD_REQUEST, detalle);
	}
}
