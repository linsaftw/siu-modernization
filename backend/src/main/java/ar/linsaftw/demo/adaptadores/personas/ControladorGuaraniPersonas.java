package ar.linsaftw.demo.adaptadores.personas;

import ar.linsaftw.demo.adaptadores.personas.DatosSinteticosPersonas.Actividad;
import ar.linsaftw.demo.adaptadores.personas.DatosSinteticosPersonas.Comision;
import ar.linsaftw.demo.adaptadores.personas.DatosSinteticosPersonas.Historial;
import ar.linsaftw.demo.adaptadores.personas.DatosSinteticosPersonas.Llamado;
import ar.linsaftw.demo.adaptadores.personas.DatosSinteticosPersonas.Persona;
import static ar.linsaftw.demo.adaptadores.personas.DatosSinteticosPersonas.registro;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Operaciones del grupo personas-docentes-alumnos del namespace compat Guarani, v1 y v2 (ADR 0014).
 *
 * <p>Forma: conforme al spec publico {@code docs/inventory/specs/guarani_v1.json} y {@code guarani_v2.json}. Datos:
 * sinteticos deterministas de {@link DatosSinteticosPersonas}. Sin paginacion del spec salvo {@code /docentes}
 * ({@code limit}/{@code page}). Las operaciones sin fuente publica (certificados de alumno) quedan en 501 por el
 * catch-all de {@code ControladorGuaraniCompat}.
 *
 * <p>GAP conocidos: {@code modalidad} de agenda se valida pero no filtra; {@code order} de docentes acepta solo
 * campos del propio registro sintetico; los objetos anidados de comision y llamado de mesa salen con sus claves y
 * valores null cuando el dato no existe en la fuente sintetica.
 */
@RestController
public class ControladorGuaraniPersonas {

    static final String CODIGO_PARAMETROS = "COMPAT_PARAMETROS_INVALIDOS";
    static final String CODIGO_NO_ENCONTRADO = "COMPAT_NO_ENCONTRADO";
    private static final Pattern FECHA = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    private static final String PREFIJO_V2 = "/guarani/rest/v2/";

    @GetMapping({"/guarani/rest/v1/personas", "/guarani/rest/v2/personas"})
    ResponseEntity<Object> personas(HttpServletRequest request,
            @RequestParam(name = "usuario", required = false) String usuario,
            @RequestParam(name = "pais", required = false) String pais,
            @RequestParam(name = "tipo_documento", required = false) String tipoDocumento,
            @RequestParam(name = "numero_documento", required = false) String numeroDocumento) {
        Integer tipo = null;
        if (tipoDocumento != null) {
            tipo = entero(tipoDocumento);
            if (tipo == null) {
                return parametroInvalido("tipo_documento debe ser entero");
            }
        }
        final Integer tipoFiltro = tipo;
        List<Object> salida = DatosSinteticosPersonas.PERSONAS.stream()
                .filter(p -> usuario == null || p.usuario().equalsIgnoreCase(usuario))
                .filter(p -> pais == null || p.pais().equalsIgnoreCase(pais))
                .filter(p -> tipoFiltro == null || p.tipoDocumento() == tipoFiltro)
                .filter(p -> numeroDocumento == null || p.numeroDocumento().equals(numeroDocumento))
                .map(p -> (Object) registro(DatosSinteticosPersonas.CLAVES_CONTACTO, mapa(
                        "email", p.email(), "telefono", p.telefono(), "persona", p.id())))
                .toList();
        return ok(salida);
    }

    @GetMapping({"/guarani/rest/v1/personas/{persona}/agenda", "/guarani/rest/v2/personas/{persona}/agenda"})
    ResponseEntity<Object> agenda(HttpServletRequest request, @PathVariable("persona") String persona,
            @RequestParam(name = "fecha", required = false) String fecha,
            @RequestParam(name = "modalidad", required = false) String modalidad) {
        Persona p = personaPorPath(persona);
        if (p == null) {
            return noExiste();
        }
        if (fecha != null && !FECHA.matcher(fecha).matches()) {
            return parametroInvalido("fecha debe tener formato AAAA-MM-DD");
        }
        if (modalidad != null && !"true".equalsIgnoreCase(modalidad) && !"false".equalsIgnoreCase(modalidad)) {
            return parametroInvalido("modalidad debe ser true o false");
        }
        List<Object> salida = DatosSinteticosPersonas.AGENDA.getOrDefault(p.id(), List.of()).stream()
                .filter(a -> fecha == null || a.horario().startsWith(fecha))
                .map(a -> (Object) agendaDe(p, a))
                .toList();
        return ok(salida);
    }

    @GetMapping({"/guarani/rest/v1/personas/{persona}/datosanalitico",
            "/guarani/rest/v2/personas/{persona}/datosanalitico"})
    ResponseEntity<Object> datosAnalitico(HttpServletRequest request, @PathVariable("persona") String persona,
            @RequestParam(name = "codigo_titulo_araucano", required = false) String codigoTitulo) {
        Persona p = personaPorPath(persona);
        if (p == null) {
            return noExiste();
        }
        List<String> claves = version(request).equals("v2")
                ? DatosSinteticosPersonas.CLAVES_HISTORIA_V2
                : DatosSinteticosPersonas.CLAVES_HISTORIA_V1;
        List<Object> salida = DatosSinteticosPersonas.HISTORIAL.getOrDefault(p.id(), List.of()).stream()
                .filter(h -> codigoTitulo == null || h.tituloAraucano().equals(codigoTitulo))
                .map(h -> (Object) registro(claves, historialDe(h)))
                .toList();
        return ok(salida);
    }

    @GetMapping({"/guarani/rest/v1/personas/{persona}/datospersonales",
            "/guarani/rest/v2/personas/{persona}/datospersonales"})
    ResponseEntity<Object> datosPersonales(HttpServletRequest request, @PathVariable("persona") String persona) {
        Persona p = personaPorPath(persona);
        if (p == null) {
            return noExiste();
        }
        return ok(List.of(registro(DatosSinteticosPersonas.CLAVES_PERSONA, mapa(
                "apellido", p.apellido(),
                "nombres", p.nombres(),
                "genero", p.genero(),
                "fecha_nacimiento", p.fechaNacimiento(),
                "nacionalidad", p.pais(),
                "legajo", p.legajo(),
                "pais_origen", p.pais(),
                "telefono_celular", p.telefono(),
                "mail", p.email(),
                "documento", p.numeroDocumento()))));
    }

    @GetMapping({"/guarani/rest/v1/docentes", "/guarani/rest/v2/docentes"})
    ResponseEntity<Object> docentes(HttpServletRequest request,
            @RequestParam(name = "apellido", required = false) String apellido,
            @RequestParam(name = "nombres", required = false) String nombres,
            @RequestParam(name = "tipo_documento", required = false) String tipoDocumento,
            @RequestParam(name = "nro_documento", required = false) String nroDocumento,
            @RequestParam(name = "order", required = false) String order,
            @RequestParam(name = "limit", required = false) String limite,
            @RequestParam(name = "page", required = false) String pagina) {
        Integer tipo = null;
        if (tipoDocumento != null) {
            tipo = entero(tipoDocumento);
            if (tipo == null) {
                return parametroInvalido("tipo_documento debe ser entero");
            }
        }
        Integer limit = null;
        if (limite != null) {
            limit = entero(limite);
            if (limit == null || limit <= 0) {
                return parametroInvalido("limit debe ser entero positivo");
            }
        }
        Integer page = null;
        if (pagina != null) {
            page = entero(pagina);
            if (page == null || page <= 0 || limit == null) {
                return parametroInvalido("page debe ser entero positivo y requiere limit");
            }
        }
        Comparator<Persona> orden = Comparator.comparingInt(Persona::id);
        if (order != null) {
            boolean desc = order.startsWith("-");
            String campo = desc ? order.substring(1) : order;
            Comparator<Persona> base = comparadorDe(campo);
            if (base == null) {
                return parametroInvalido("order admite apellido, nombres, legajo, docente o nro_documento");
            }
            orden = desc ? base.reversed() : base;
        }
        final Integer tipoFiltro = tipo;
        List<Persona> filtrados = DatosSinteticosPersonas.docentes().stream()
                .filter(p -> apellido == null || p.apellido().toLowerCase(Locale.ROOT)
                        .contains(apellido.toLowerCase(Locale.ROOT)))
                .filter(p -> nombres == null || p.nombres().toLowerCase(Locale.ROOT)
                        .contains(nombres.toLowerCase(Locale.ROOT)))
                .filter(p -> tipoFiltro == null || p.tipoDocumento() == tipoFiltro)
                .filter(p -> nroDocumento == null || p.numeroDocumento().equals(nroDocumento))
                .sorted(orden)
                .toList();
        if (limit != null) {
            int desde = Math.min((page == null ? 0 : (page - 1) * limit), filtrados.size());
            int hasta = Math.min(desde + limit, filtrados.size());
            filtrados = filtrados.subList(desde, hasta);
        }
        List<Object> salida = new ArrayList<>();
        filtrados.forEach(p -> salida.add(registro(DatosSinteticosPersonas.CLAVES_DOCENTE, docenteDe(p))));
        return ok(salida);
    }

    @GetMapping({"/guarani/rest/v1/docentes/{id_docente}", "/guarani/rest/v2/docentes/{id_docente}"})
    ResponseEntity<Object> docente(HttpServletRequest request, @PathVariable("id_docente") String idDocente) {
        Persona p = docentePorPath(idDocente);
        if (p == null) {
            return noExiste();
        }
        return ok(registro(DatosSinteticosPersonas.CLAVES_DOCENTE, docenteDe(p)));
    }

    @GetMapping({"/guarani/rest/v1/docentes/{id_docente}/comisiones",
            "/guarani/rest/v2/docentes/{id_docente}/comisiones"})
    ResponseEntity<Object> docenteComisiones(HttpServletRequest request,
            @PathVariable("id_docente") String idDocente) {
        Persona p = docentePorPath(idDocente);
        if (p == null) {
            return noExiste();
        }
        List<Object> salida = DatosSinteticosPersonas.COMISIONES.getOrDefault(p.docente(), List.of()).stream()
                .map(c -> (Object) responsabilidadDe(c))
                .toList();
        return ok(salida);
    }

    @GetMapping({"/guarani/rest/v1/docentes/{id_docente}/mesas", "/guarani/rest/v2/docentes/{id_docente}/mesas"})
    ResponseEntity<Object> docenteMesas(HttpServletRequest request, @PathVariable("id_docente") String idDocente) {
        Persona p = docentePorPath(idDocente);
        if (p == null) {
            return noExiste();
        }
        List<Object> salida = DatosSinteticosPersonas.MESAS.getOrDefault(p.docente(), List.of()).stream()
                .map(l -> (Object) rolDe(l))
                .toList();
        return ok(salida);
    }

    @GetMapping({"/guarani/rest/v1/alumnos", "/guarani/rest/v2/alumnos"})
    ResponseEntity<Object> alumnos(HttpServletRequest request,
            @RequestParam(name = "tipo_documento", required = false) String tipoDocumento,
            @RequestParam(name = "numero_documento", required = false) String numeroDocumento) {
        if (tipoDocumento == null || numeroDocumento == null) {
            return parametroInvalido("tipo_documento y numero_documento son obligatorios");
        }
        Integer tipo = entero(tipoDocumento);
        if (tipo == null) {
            return parametroInvalido("tipo_documento debe ser entero");
        }
        return DatosSinteticosPersonas.PERSONAS.stream()
                .filter(p -> p.alumno() && p.tipoDocumento() == tipo && p.numeroDocumento().equals(numeroDocumento))
                .findFirst()
                .<ResponseEntity<Object>>map(p -> ok(registro(DatosSinteticosPersonas.CLAVES_ALUMNO,
                        mapa("email", p.email(), "telefono", p.telefono()))))
                .orElseGet(ControladorGuaraniPersonas::noExiste);
    }

    // ---- construccion de respuestas -----------------------------------------------------------------------

    private static Map<String, Object> agendaDe(Persona p, Actividad a) {
        return registro(DatosSinteticosPersonas.CLAVES_AGENDA, mapa(
                "tipo_actividad", a.tipoActividad(),
                "tipo_persona", p.alumno() ? "ALUMNO" : "DOCENTE",
                "legajo", p.legajo(),
                "actividad", a.actividad(),
                "horario", a.horario(),
                "ubicacion", a.ubicacion(),
                "modalidad", a.modalidad()));
    }

    private static Map<String, Object> historialDe(Historial h) {
        return mapa(
                "titulo_araucano", h.tituloAraucano(),
                "titulo_nombre", h.tituloNombre(),
                "tipo", "ACTIVIDAD",
                "actividad_codigo", h.actividadCodigo(),
                "actividad_nombre", h.actividadNombre(),
                "nota", h.nota(),
                "resultado", h.resultado(),
                "fecha", h.fecha());
    }

    private static Map<String, Object> docenteDe(Persona p) {
        return mapa(
                "docente", p.docente(),
                "legajo", p.legajo(),
                "pais_documento", p.pais().equals("AR") ? 1 : 2,
                "tipo_documento", p.tipoDocumento(),
                "nro_documento", p.numeroDocumento(),
                "apellido", p.apellido(),
                "nombres", p.nombres(),
                "email", p.email());
    }

    private static Map<String, Object> responsabilidadDe(Comision c) {
        Map<String, Object> comision = registro(DatosSinteticosPersonas.CLAVES_COMISION, mapa(
                "comision", c.comision(),
                "nombre", c.nombre(),
                "catedra", c.catedra(),
                "modalidades", List.of(),
                "instancias", List.of(),
                "horarios", List.of(),
                "docentes", List.of()));
        return registro(DatosSinteticosPersonas.CLAVES_RESPONSABILIDAD, mapa(
                "responsabilidad", c.responsabilidad(),
                "comision", comision));
    }

    private static Map<String, Object> rolDe(Llamado l) {
        Map<String, Object> llamado = registro(DatosSinteticosPersonas.CLAVES_LLAMADO, mapa(
                "llamado_mesa", l.llamadoMesa(),
                "fecha", l.fecha(),
                "hora_inicio", l.horaInicio(),
                "hora_finalizacion", l.horaFinalizacion(),
                "cupo", l.cupo()));
        return registro(DatosSinteticosPersonas.CLAVES_ROL_MESA, mapa(
                "rol", l.rol(),
                "llamado_mesa", llamado));
    }

    /** Orden por campo de docente; null si el campo no existe. */
    private static Comparator<Persona> comparadorDe(String campo) {
        return switch (campo) {
            case "apellido" -> Comparator.comparing(Persona::apellido);
            case "nombres" -> Comparator.comparing(Persona::nombres);
            case "legajo" -> Comparator.comparing(Persona::legajo);
            case "docente" -> Comparator.comparingInt(Persona::id);
            case "nro_documento" -> Comparator.comparing(Persona::numeroDocumento);
            default -> null;
        };
    }

    // ---- utilidades ---------------------------------------------------------------------------------------

    private static Persona personaPorPath(String valor) {
        Integer id = entero(valor);
        return id == null ? null : DatosSinteticosPersonas.porId(id);
    }

    private static Persona docentePorPath(String valor) {
        Integer id = entero(valor);
        return id == null ? null : DatosSinteticosPersonas.porDocente(id);
    }

    private static Integer entero(String valor) {
        try {
            return Integer.valueOf(valor.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** Mapa con pares clave, valor; admite valores null (a diferencia de Map.of). */
    private static Map<String, Object> mapa(Object... pares) {
        Map<String, Object> salida = new HashMap<>();
        for (int i = 0; i < pares.length; i += 2) {
            salida.put(Objects.requireNonNull((String) pares[i]), pares[i + 1]);
        }
        return salida;
    }

    private static String version(HttpServletRequest request) {
        return request.getRequestURI().startsWith(PREFIJO_V2) ? "v2" : "v1";
    }

    private static <T> ResponseEntity<Object> ok(T cuerpo) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(cuerpo);
    }

    private static ResponseEntity<Object> noExiste() {
        return problema(HttpStatus.NOT_FOUND, CODIGO_NO_ENCONTRADO, "El recurso no existe en la demo sintetica.");
    }

    private static ResponseEntity<Object> parametroInvalido(String detalle) {
        return problema(HttpStatus.BAD_REQUEST, CODIGO_PARAMETROS, detalle);
    }

    private static ResponseEntity<Object> problema(HttpStatus estado, String codigo, String detalle) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(estado, detalle);
        problema.setTitle(estado.getReasonPhrase());
        problema.setProperty("codigo", codigo);
        return ResponseEntity.status(estado).header(HttpHeaders.CONTENT_TYPE,
                MediaType.APPLICATION_PROBLEM_JSON_VALUE).body(problema);
    }
}
