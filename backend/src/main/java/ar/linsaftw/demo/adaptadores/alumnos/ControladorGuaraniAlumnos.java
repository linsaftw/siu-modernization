package ar.linsaftw.demo.adaptadores.alumnos;

import ar.linsaftw.demo.adaptadores.alumnos.DatosSinteticosAlumnos.Filtros;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Operaciones de alumnos solo v2 del namespace compat Guarani (ADR 0014):
 * {@code GET /guarani/rest/v2/alumnos-cambios-calidades}, {@code alumnos-no-regulares} y {@code alumnos-pasivos}.
 *
 * <p>Forma: conforme a {@code docs/inventory/specs/guarani_v2.json}. Parametros: {@code fecha_desde} y
 * {@code fecha_hasta} obligatorios (AAAA-MM-DD, desde no posterior a hasta); faltantes o invalidos responden
 * 400 {@code COMPAT_PARAMETROS_INVALIDOS}. Sin coincidencias responde 200 con {@code []}. Datos sinteticos de
 * {@link DatosSinteticosAlumnos}; no son compatibilidad real con Guarani.
 */
@RestController
class ControladorGuaraniAlumnos {

    static final String CODIGO_PARAMETROS = "COMPAT_PARAMETROS_INVALIDOS";
    private static final Pattern FECHA = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

    @GetMapping("/guarani/rest/v2/alumnos-cambios-calidades")
    ResponseEntity<Object> cambiosCalidades(@RequestParam Map<String, String> parametros) {
        try {
            return ok(DatosSinteticosAlumnos.cambiosCalidades(filtros(parametros, true)));
        } catch (IllegalArgumentException e) {
            return parametroInvalido(e.getMessage());
        }
    }

    @GetMapping("/guarani/rest/v2/alumnos-no-regulares")
    ResponseEntity<Object> noRegulares(@RequestParam Map<String, String> parametros) {
        try {
            return ok(DatosSinteticosAlumnos.noRegulares(filtros(parametros, false)));
        } catch (IllegalArgumentException e) {
            return parametroInvalido(e.getMessage());
        }
    }

    @GetMapping("/guarani/rest/v2/alumnos-pasivos")
    ResponseEntity<Object> pasivos(@RequestParam Map<String, String> parametros) {
        try {
            return ok(DatosSinteticosAlumnos.pasivos(filtros(parametros, true)));
        } catch (IllegalArgumentException e) {
            return parametroInvalido(e.getMessage());
        }
    }

    /** Valida y normaliza los filtros; lanza IllegalArgumentException con el detalle para el 400. */
    private static Filtros filtros(Map<String, String> p, boolean conMotivo) {
        LocalDate desde = fecha(p, "fecha_desde");
        LocalDate hasta = fecha(p, "fecha_hasta");
        if (desde.isAfter(hasta)) {
            throw new IllegalArgumentException("fecha_desde no puede ser posterior a fecha_hasta");
        }
        String cobrable = p.get("plan_cobrable");
        if (cobrable != null) {
            cobrable = cobrable.trim().toUpperCase(Locale.ROOT);
            if (!cobrable.equals("S") && !cobrable.equals("N")) {
                throw new IllegalArgumentException("plan_cobrable debe ser S o N");
            }
        }
        return new Filtros(desde, hasta, entero(p, "persona"), entero(p, "propuesta"), entero(p, "plan"),
                cobrable, entero(p, "nro_transaccion"), conMotivo ? entero(p, "motivo_calidad") : null);
    }

    private static LocalDate fecha(Map<String, String> p, String nombre) {
        String valor = p.get(nombre);
        if (valor == null || !FECHA.matcher(valor).matches()) {
            throw new IllegalArgumentException(nombre + " es obligatorio y debe tener formato AAAA-MM-DD");
        }
        try {
            return LocalDate.parse(valor);
        } catch (java.time.DateTimeException e) {
            throw new IllegalArgumentException(nombre + " no es una fecha valida");
        }
    }

    private static Integer entero(Map<String, String> p, String nombre) {
        String valor = p.get(nombre);
        if (valor == null) {
            return null;
        }
        try {
            return Integer.valueOf(valor.trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(nombre + " debe ser entero");
        }
    }

    private static <T> ResponseEntity<Object> ok(T cuerpo) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(cuerpo);
    }

    private static ResponseEntity<Object> parametroInvalido(String detalle) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, detalle);
        problema.setTitle(HttpStatus.BAD_REQUEST.getReasonPhrase());
        problema.setProperty("codigo", CODIGO_PARAMETROS);
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_PROBLEM_JSON_VALUE)
                .body(problema);
    }
}
