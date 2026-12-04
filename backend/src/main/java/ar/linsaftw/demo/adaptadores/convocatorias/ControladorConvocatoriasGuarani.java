package ar.linsaftw.demo.adaptadores.convocatorias;

import ar.linsaftw.demo.adaptadores.convocatorias.DatosSinteticosConvocatorias.Aspirante;
import static ar.linsaftw.demo.adaptadores.convocatorias.DatosSinteticosConvocatorias.FECHA_SEMILLA;
import static ar.linsaftw.demo.adaptadores.convocatorias.DatosSinteticosConvocatorias.mapa;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Operaciones del grupo convocatorias-preinscriptos-inscripciones del namespace compat Guarani, v1 y v2 (ADR 0014).
 *
 * <p>Forma: claves exactas del spec publico {@code docs/inventory/specs/guarani_v1.json} y {@code guarani_v2.json}
 * (cada version con su propio conjunto de claves). Datos: sinteticos de {@link DatosSinteticosConvocatorias}.
 * Escrituras idempotentes: PUT aplica el mismo valor cuantas veces se repita; el POST de reapertura responde 422 a la
 * segunda vez y no duplica nada.
 *
 * <p>GAP conocidos: campos de PUT fuera de los declarados se ignoran; {@code fecha_evaluacion_ha} de v1 repite el
 * valor de {@code fecha_evaluacion_ha_desde}; la agenda de preinscriptos no tiene fecha en el objeto Turno del spec,
 * asi que el filtro {@code fecha} se aplica sobre el almacen interno; los datos censales y documentos de una
 * reapertura se guardan como referencia (sin nombre ni valor cuando el spec no lo pide en la entrada).
 */
@RestController
public class ControladorConvocatoriasGuarani {

    static final String CODIGO_PARAMETROS = "COMPAT_PARAMETROS_INVALIDOS";
    static final String CODIGO_NO_ENCONTRADO = "COMPAT_NO_ENCONTRADO";
    static final String CODIGO_REAPERTURA_DUPLICADA = "COMPAT_REAPERTURA_DUPLICADA";
    private static final Pattern FECHA = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    private static final Pattern CUIL = Pattern.compile("\\d{11}");
    private static final Set<String> CAMPOS_PUT = Set.of("fecha_desde", "fecha_hasta", "fecha_evaluacion_ha_desde",
            "fecha_evaluacion_ha_hasta", "descripcion");
    private static final Set<String> CAMPOS_DEFINICION_COMUNES = Set.of("titulo", "descripcion", "fecha_desde",
            "fecha_hasta", "fecha_evaluacion_ha_desde", "activo", "kolla_id_habilitacion", "kolla_unidad_gestion",
            "edad_desde", "edad_hasta", "trabaja", "tiene_hijos", "alquila", "tiene_cobertura_de_salud",
            "vive_cursa_misma_localidad", "alcance", "modalidades", "ubicaciones", "datos_censales");
    private static final String PREFIJO_V2 = "/guarani/rest/v2/";

    @PutMapping({"/guarani/rest/v1/convocatorias/{id_convocatoria}", "/guarani/rest/v2/convocatorias/{id_convocatoria}"})
    ResponseEntity<Object> modificarConvocatoria(@PathVariable("id_convocatoria") String id,
            @RequestBody(required = false) Map<String, Object> cuerpo) {
        Integer convocatoria = entero(id);
        if (convocatoria == null) {
            return parametroInvalido("id_convocatoria debe ser entero");
        }
        Map<String, Object> definicion = DatosSinteticosConvocatorias.definicion(convocatoria);
        if (definicion == null) {
            return noEncontrado();
        }
        if (cuerpo == null) {
            return parametroInvalido("el cuerpo de la convocatoria es obligatorio");
        }
        Map<String, Object> cambios = new LinkedHashMap<>();
        for (Map.Entry<String, Object> campo : cuerpo.entrySet()) {
            if (!CAMPOS_PUT.contains(campo.getKey())) {
                continue;
            }
            if (!(campo.getValue() instanceof String valor)) {
                return parametroInvalido(campo.getKey() + " debe ser texto");
            }
            if (campo.getKey().startsWith("fecha_") && !FECHA.matcher(valor).matches()) {
                return parametroInvalido(campo.getKey() + " debe tener formato AAAA-MM-DD");
            }
            cambios.put(campo.getKey(), valor);
        }
        definicion.putAll(cambios);
        return ResponseEntity.noContent().build();
    }

    @GetMapping({"/guarani/rest/v1/convocatorias/{id_convocatoria}/definicion",
            "/guarani/rest/v2/convocatorias/{id_convocatoria}/definicion"})
    ResponseEntity<Object> definicion(HttpServletRequest request, @PathVariable("id_convocatoria") String id) {
        Integer convocatoria = entero(id);
        if (convocatoria == null) {
            return parametroInvalido("id_convocatoria debe ser entero");
        }
        Map<String, Object> definicion = DatosSinteticosConvocatorias.definicion(convocatoria);
        if (definicion == null) {
            return noEncontrado();
        }
        return ok(List.of(definicionDe(version(request), definicion)));
    }

    @GetMapping({"/guarani/rest/v1/convocatorias/{id_convocatoria}/aspirantes",
            "/guarani/rest/v2/convocatorias/{id_convocatoria}/aspirantes"})
    ResponseEntity<Object> aspirantes(HttpServletRequest request, @PathVariable("id_convocatoria") String id,
            @RequestParam(name = "cuil", required = false) String cuil,
            @RequestParam(name = "con_reaperturas", required = false) String conReaperturas) {
        Integer convocatoria = entero(id);
        if (convocatoria == null) {
            return parametroInvalido("id_convocatoria debe ser entero");
        }
        if (DatosSinteticosConvocatorias.definicion(convocatoria) == null) {
            return noEncontrado();
        }
        boolean v2 = "v2".equals(version(request));
        if (v2 && cuil != null && !CUIL.matcher(cuil).matches()) {
            return parametroInvalido("cuil debe tener 11 digitos");
        }
        if (v2 && conReaperturas != null && !"S".equals(conReaperturas) && !"N".equals(conReaperturas)) {
            return parametroInvalido("con_reaperturas debe ser S o N");
        }
        List<Object> salida = new ArrayList<>();
        for (Aspirante aspirante : DatosSinteticosConvocatorias.aspirantes(convocatoria)) {
            if (v2 && cuil != null && !aspirante.cuil().equals(cuil)) {
                continue;
            }
            boolean tieneReapertura = DatosSinteticosConvocatorias.reapertura(convocatoria, aspirante.cuil()) != null;
            if (v2 && conReaperturas != null && tieneReapertura != "S".equals(conReaperturas)) {
                continue;
            }
            salida.add(aspiranteDe(v2, convocatoria, aspirante));
        }
        return ok(salida);
    }

    @PostMapping("/guarani/rest/v2/reaperturas-convocatorias")
    ResponseEntity<Object> reaperturaConvocatoria(@RequestBody(required = false) Map<String, Object> cuerpo) {
        if (cuerpo == null) {
            return parametroInvalido("el cuerpo de la reapertura es obligatorio");
        }
        Integer convocatoria = enteroDe(cuerpo.get("id_convocatoria"));
        if (convocatoria == null) {
            return parametroInvalido("id_convocatoria es obligatorio y debe ser entero");
        }
        if (!(cuerpo.get("cuil") instanceof String cuil) || !CUIL.matcher(cuil).matches()) {
            return parametroInvalido("cuil es obligatorio y debe tener 11 digitos");
        }
        if (cuerpo.containsKey("fecha_hasta") && !(cuerpo.get("fecha_hasta") instanceof String)) {
            return parametroInvalido("fecha_hasta debe ser texto");
        }
        if (cuerpo.containsKey("observaciones") && !(cuerpo.get("observaciones") instanceof String)) {
            return parametroInvalido("observaciones debe ser texto");
        }
        if (DatosSinteticosConvocatorias.definicion(convocatoria) == null
                || DatosSinteticosConvocatorias.aspirante(convocatoria, cuil) == null) {
            return problema(HttpStatus.NOT_FOUND, CODIGO_NO_ENCONTRADO,
                    "No existe el id_convocatoria o el cuil en la demo sintetica.");
        }
        Map<String, Object> reapertura = mapa("fecha_reapertura", FECHA_SEMILLA,
                "datos_censales", new ArrayList<>(),
                "documentos", new ArrayList<>());
        if (DatosSinteticosConvocatorias.registrarReapertura(convocatoria, cuil, reapertura) != null) {
            return problema(HttpStatus.UNPROCESSABLE_ENTITY, CODIGO_REAPERTURA_DUPLICADA,
                    "Ya se llevo a cabo una reapertura para ese cuil y esa convocatoria.");
        }
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @GetMapping({"/guarani/rest/v1/preinscriptos/{id_preinscripcion}/agenda",
            "/guarani/rest/v2/preinscriptos/{id_preinscripcion}/agenda"})
    ResponseEntity<Object> agendaPreinscripto(@PathVariable("id_preinscripcion") String id,
            @RequestParam(name = "fecha", required = false) String fecha) {
        Integer preinscripto = entero(id);
        if (preinscripto == null) {
            return parametroInvalido("id_preinscripcion debe ser entero");
        }
        var dias = DatosSinteticosConvocatorias.agenda(preinscripto);
        if (dias == null) {
            return noEncontrado();
        }
        if (fecha != null && !FECHA.matcher(fecha).matches()) {
            return parametroInvalido("fecha debe tener formato AAAA-MM-DD");
        }
        List<Object> salida = new ArrayList<>();
        dias.forEach((dia, turnos) -> {
            if (fecha == null || dia.equals(fecha)) {
                turnos.forEach(t -> salida.add(new LinkedHashMap<>(t)));
            }
        });
        return ok(salida);
    }

    @GetMapping({"/guarani/rest/v1/inscripciones/{id_inscripcion}", "/guarani/rest/v2/inscripciones/{id_inscripcion}"})
    ResponseEntity<Object> inscripcion(@PathVariable("id_inscripcion") String id) {
        Integer inscripcion = entero(id);
        if (inscripcion == null) {
            return parametroInvalido("id_inscripcion debe ser entero");
        }
        Map<String, Object> datos = DatosSinteticosConvocatorias.inscripcion(inscripcion);
        if (datos == null) {
            return noEncontrado();
        }
        return ok(new LinkedHashMap<>(datos));
    }

    // ---- forma por version ---------------------------------------------------------------------------------

    /** Claves de DefinicionConvocatoria: v1 usa fecha_evaluacion_ha y no tiene documentos (spec v1). */
    private static Map<String, Object> definicionDe(String version, Map<String, Object> fuente) {
        boolean v2 = "v2".equals(version);
        Map<String, Object> salida = new LinkedHashMap<>();
        for (String clave : CAMPOS_DEFINICION_COMUNES) {
            salida.put(clave, fuente.get(clave));
        }
        if (v2) {
            salida.put("fecha_evaluacion_ha_hasta", fuente.get("fecha_evaluacion_ha_hasta"));
            salida.put("documentos", fuente.get("documentos"));
        } else {
            salida.put("fecha_evaluacion_ha", fuente.get("fecha_evaluacion_ha_desde"));
        }
        return salida;
    }

    /** Claves de AspiranteConvocatoria: v2 agrega documentos y reaperturas (spec v2). */
    private static Map<String, Object> aspiranteDe(boolean v2, int convocatoria, Aspirante a) {
        Map<String, Object> salida = new LinkedHashMap<>();
        salida.put("pais_documento", a.paisDocumento());
        salida.put("tipo_documento", a.tipoDocumento());
        salida.put("nro_documento", a.nroDocumento());
        salida.put("apellido", a.apellido());
        salida.put("nombres", a.nombres());
        salida.put("genero", a.genero());
        salida.put("identidad_genero", 1);
        salida.put("identidad_genero_otro", null);
        salida.put("fecha_nacimiento", a.fechaNacimiento());
        salida.put("nacionalidad", List.of(mapa("valor", "ARG", "descripcion", "Argentina (sintetica)")));
        salida.put("cuil", a.cuil());
        salida.put("email", a.email());
        salida.put("datos_censales", List.of());
        salida.put("datos_academicos", List.of());
        salida.put("formulario", a.formulario());
        salida.put("hash", a.hash());
        salida.put("fecha_respuesta", "2027-03-05 12:00:00");
        if (v2) {
            salida.put("documentos", List.of(mapa("requisito", 502, "nombre", "Recibo de Sueldo",
                    "extension", "pdf", "obligatorio", "S", "no_posee", "N")));
            Map<String, Object> reapertura = DatosSinteticosConvocatorias.reapertura(convocatoria, a.cuil());
            salida.put("reaperturas", reapertura == null ? List.of() : List.of(reapertura));
        }
        return salida;
    }

    // ---- utilidades ----------------------------------------------------------------------------------------

    private static Integer entero(String valor) {
        try {
            return Integer.valueOf(valor.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static Integer enteroDe(Object valor) {
        if (valor instanceof Integer entero) {
            return entero;
        }
        if (valor instanceof Number numero && numero.doubleValue() == Math.rint(numero.doubleValue())) {
            return numero.intValue();
        }
        return valor instanceof String texto ? entero(texto) : null;
    }

    private static String version(HttpServletRequest request) {
        return request.getRequestURI().startsWith(PREFIJO_V2) ? "v2" : "v1";
    }

    private static <T> ResponseEntity<Object> ok(T cuerpo) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(cuerpo);
    }

    private static ResponseEntity<Object> noEncontrado() {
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
