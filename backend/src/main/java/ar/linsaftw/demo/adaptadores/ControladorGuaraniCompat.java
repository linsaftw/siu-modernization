package ar.linsaftw.demo.adaptadores;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

/**
 * Namespace compat {@code /guarani/rest/v1|v2}. Implementado: GET status e info. Todo lo demas del spec
 * responde 501 {@code COMPAT_NO_IMPLEMENTADO}; lo que no existe en el spec responde 404 y un metodo no
 * declarado para una ruta del spec responde 405. Nada de esto cuenta como compatibilidad Guarani.
 */
@RestController
class ControladorGuaraniCompat {

    static final String PREFIJO = "/guarani/rest/";
    static final String CODIGO_NO_IMPLEMENTADO = "COMPAT_NO_IMPLEMENTADO";
    static final String CODIGO_NO_EXISTE = "COMPAT_RUTA_NO_EXISTE";
    static final String CODIGO_METODO = "COMPAT_METODO_NO_PERMITIDO";
    private static final Pattern VARIABLE = Pattern.compile("\\{[^/}]+}");

    @GetMapping({"/guarani/rest/v1/status", "/guarani/rest/v2/status"})
    ResponseEntity<Void> status() {
        return ResponseEntity.ok().build();
    }

    @GetMapping({"/guarani/rest/v1/info", "/guarani/rest/v2/info"})
    ResponseEntity<InfoGuarani> info(HttpServletRequest request) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON)
                .body(InfoGuarani.de(versionDe(request)));
    }

    /** Resto de rutas del namespace: resuelve contra la tabla generada del spec. */
    @RequestMapping(value = "/guarani/rest/**", method = {RequestMethod.GET, RequestMethod.HEAD,
            RequestMethod.POST, RequestMethod.PUT, RequestMethod.PATCH, RequestMethod.DELETE,
            RequestMethod.OPTIONS, RequestMethod.TRACE})
    ResponseEntity<ProblemDetail> resto(HttpServletRequest request) {
        String version = versionDe(request);
        String ruta = rutaDentro(request);
        String metodo = request.getMethod();
        List<RutasGuarani.Ruta> candidatas = RutasGuarani.TODAS.stream()
                .filter(r -> r.version().equals(version) && coincide(r.plantilla(), ruta))
                .toList();
        if (candidatas.isEmpty()) {
            return problema(HttpStatus.NOT_FOUND, CODIGO_NO_EXISTE,
                    "La ruta no existe en el spec Guarani " + version + ".", null);
        }
        boolean metodoDeclarado = candidatas.stream().anyMatch(r -> r.metodo().equals(metodo));
        if (!metodoDeclarado) {
            Set<String> permitidos = new TreeSet<>();
            candidatas.forEach(r -> permitidos.add(r.metodo()));
            return problema(HttpStatus.METHOD_NOT_ALLOWED, CODIGO_METODO,
                    "Metodo no declarado para esta ruta en el spec Guarani " + version + ".",
                    String.join(", ", permitidos));
        }
        return problema(HttpStatus.NOT_IMPLEMENTED, CODIGO_NO_IMPLEMENTADO,
                "Operacion del spec Guarani " + version + " sin implementar (GAP). No es compatibilidad.", null);
    }

    private static ResponseEntity<ProblemDetail> problema(HttpStatus estado, String codigo, String detalle,
            String allow) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(estado, detalle);
        problema.setTitle(estado.getReasonPhrase());
        problema.setProperty("codigo", codigo);
        ResponseEntity.BodyBuilder respuesta = ResponseEntity.status(estado)
                .contentType(MediaType.APPLICATION_PROBLEM_JSON);
        if (allow != null) {
            respuesta.header(HttpHeaders.ALLOW, allow);
        }
        return respuesta.body(problema);
    }

    /** Version del segmento tras el prefijo; "v1" o "v2". Cualquier otra cosa se trata como ruta inexistente. */
    private static String versionDe(HttpServletRequest request) {
        String resto = restoTrasPrefijo(request);
        int fin = resto.indexOf('/');
        return fin < 0 ? resto : resto.substring(0, fin);
    }

    /** Ruta sin prefijo {@code /guarani/rest/vN}, p. ej. {@code /status}. */
    private static String rutaDentro(HttpServletRequest request) {
        String resto = restoTrasPrefijo(request);
        int barra = resto.indexOf('/');
        return barra < 0 ? "" : resto.substring(barra);
    }

    /** Lo que sigue a {@code /guarani/rest/}, p. ej. {@code v1/alumnos}. Vacio si la URI no tiene el prefijo. */
    private static String restoTrasPrefijo(HttpServletRequest request) {
        String uri = request.getRequestURI();
        return uri.startsWith(PREFIJO) ? uri.substring(PREFIJO.length()) : "";
    }

    static boolean coincide(String plantilla, String ruta) {
        Matcher m = VARIABLE.matcher(plantilla);
        StringBuilder regex = new StringBuilder("^");
        int desde = 0;
        while (m.find()) {
            regex.append(Pattern.quote(plantilla.substring(desde, m.start()))).append("[^/]+");
            desde = m.end();
        }
        regex.append(Pattern.quote(plantilla.substring(desde))).append("$");
        return Pattern.compile(regex.toString()).matcher(ruta).matches();
    }
}
