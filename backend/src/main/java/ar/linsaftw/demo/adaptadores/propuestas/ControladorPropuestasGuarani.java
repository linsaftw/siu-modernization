package ar.linsaftw.demo.adaptadores.propuestas;

import ar.linsaftw.demo.adaptadores.propuestas.AlmacenPropuestasGuarani.Plan;
import ar.linsaftw.demo.adaptadores.propuestas.AlmacenPropuestasGuarani.PlanVersion;
import ar.linsaftw.demo.adaptadores.propuestas.AlmacenPropuestasGuarani.Propuesta;
import ar.linsaftw.demo.adaptadores.propuestas.AlmacenPropuestasGuarani.ResponsableAcademica;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Operaciones Guarani del grupo propuestas-planes-notificaciones, en v1 y v2 (forma publica del spec,
 * datos sinteticos). Estados HTTP: solo los que declara el spec para cada operacion. Errores como
 * {@code ProblemDetail} con propiedad {@code codigo}, igual que el resto del namespace compat.
 * Nada de esto es drop-in de Guarani real.
 */
@RestController
class ControladorPropuestasGuarani {

    static final String CODIGO_SOLICITUD = "COMPAT_SOLICITUD_INVALIDA";
    static final String CODIGO_NO_EXISTE = "COMPAT_RECURSO_NO_EXISTE";
    private static final String ORDEN_DEFECTO = "+propuesta_nombre";

    private final AlmacenPropuestasGuarani almacen;

    ControladorPropuestasGuarani(AlmacenPropuestasGuarani almacen) {
        this.almacen = almacen;
    }

    // ------------------------------------------------------------------ formas de respuesta

    record ReferenciaTipo(int tipo, String descripcion) {
    }

    record ResponsableRespuesta(int responsable_academica, String codigo, String nombre) {
    }

    /** Forma v1 de Propuesta (spec guarani_v1.json, definitions.Propuesta). */
    record PropuestaV1(int propuesta, String codigo, String nombre, String nombre_abreviado,
            ReferenciaTipo tipo, List<ResponsableRespuesta> responsables_academicas) {
    }

    /** Forma v2 de Propuesta (spec guarani_v2.json, definitions.Propuesta). */
    record PropuestaV2(int propuesta, String propuesta_nombre_abreviado, int plan, String plan_cobrable,
            int nro_transaccion) {
    }

    record PropuestaPlanRespuesta(int propuesta, String codigo, String nombre, String tipo) {
    }

    record PlanRespuesta(int plan, String codigo, String nombre, String estado) {
    }

    record PlanVersionRespuesta(int plan_version, String codigo, String nombre, String estado,
            String fecha_entrada_vigencia, PropuestaPlanRespuesta propuesta, PlanRespuesta plan) {
    }

    record ActividadRespuesta(String codigo, String nombre, boolean optativa) {
    }

    /** Cuerpo de POST /notificaciones-pagos (definitions.Notificacion_pago). */
    record NotificacionPago(Integer transaccion, String estado, String concepto) {
    }

    /** Cuerpo de POST /morosos (definitions.Notificacion). */
    record Notificacion(String fecha, List<Integer> transacciones) {
    }

    // ------------------------------------------------------------------ propuestas-formativas

    @GetMapping({"/guarani/rest/v1/propuestas-formativas"})
    ResponseEntity<?> propuestasV1(@RequestParam(required = false, name = "propuesta_codigo") String codigo,
            @RequestParam(required = false, name = "propuesta_nombre") String nombre,
            @RequestParam(required = false, name = "ra_codigo") String raCodigo,
            @RequestParam(required = false, name = "ra_nombre") String raNombre,
            @RequestParam(required = false) String order) {
        List<Propuesta> lista = listarPropuestas(codigo, nombre, raCodigo, raNombre, order);
        return ok(lista.stream().map(ControladorPropuestasGuarani::comoV1).toList());
    }

    @GetMapping({"/guarani/rest/v2/propuestas-formativas"})
    ResponseEntity<?> propuestasV2(@RequestParam(required = false, name = "propuesta_codigo") String codigo,
            @RequestParam(required = false, name = "propuesta_nombre") String nombre,
            @RequestParam(required = false, name = "ra_codigo") String raCodigo,
            @RequestParam(required = false, name = "ra_nombre") String raNombre,
            @RequestParam(required = false) String order) {
        List<Propuesta> lista = listarPropuestas(codigo, nombre, raCodigo, raNombre, order);
        return ok(lista.stream().map(ControladorPropuestasGuarani::comoV2).toList());
    }

    @GetMapping({"/guarani/rest/v1/propuestas-formativas/{id_propuesta}"})
    ResponseEntity<?> propuestaPorIdV1(@PathVariable("id_propuesta") String idPropuesta) {
        Optional<Propuesta> propuesta = almacenPropuesta(idPropuesta);
        if (propuesta.isEmpty()) {
            return noExiste("La propuesta formativa " + idPropuesta + " no existe.");
        }
        return ok(comoV1(propuesta.get()));
    }

    @GetMapping({"/guarani/rest/v2/propuestas-formativas/{id_propuesta}"})
    ResponseEntity<?> propuestaPorIdV2(@PathVariable("id_propuesta") String idPropuesta) {
        Optional<Propuesta> propuesta = almacenPropuesta(idPropuesta);
        if (propuesta.isEmpty()) {
            return noExiste("La propuesta formativa " + idPropuesta + " no existe.");
        }
        return ok(comoV2(propuesta.get()));
    }

    // ------------------------------------------------------------------ planes-versiones

    @GetMapping({"/guarani/rest/v1/planes-versiones", "/guarani/rest/v2/planes-versiones"})
    ResponseEntity<?> planesVersiones(
            @RequestParam(required = false, name = "propuesta_nombre") String propuestaNombre,
            @RequestParam(required = false, name = "propuesta_codigo") String propuestaCodigo,
            @RequestParam(required = false, name = "plan_nombre") String planNombre,
            @RequestParam(required = false, name = "plan_codigo") String planCodigo,
            @RequestParam(required = false, name = "version_nombre") String versionNombre,
            @RequestParam(required = false, name = "version_codigo") String versionCodigo,
            @RequestParam(required = false, name = "titulo_araucano") String tituloAraucano) {
        Filtro fPropNombre = Filtro.de(propuestaNombre);
        Filtro fPropCodigo = Filtro.de(propuestaCodigo);
        Filtro fPlanNombre = Filtro.de(planNombre);
        Filtro fPlanCodigo = Filtro.de(planCodigo);
        Filtro fVersionNombre = Filtro.de(versionNombre);
        Filtro fVersionCodigo = Filtro.de(versionCodigo);
        // titulo_araucano no tiene campo propio en el modelo sintetico: se compara con el nombre de la version.
        Filtro fTitulo = Filtro.de(tituloAraucano);
        List<PlanVersionRespuesta> salida = new ArrayList<>();
        for (PlanVersion v : almacen.planesVersiones()) {
            Propuesta p = almacen.propuestaDeVersion(v).orElseThrow();
            Plan pl = almacen.plan(v.planId()).orElseThrow();
            boolean cumple = Filtro.cumple(fPropNombre, p.nombre()) && Filtro.cumple(fPropCodigo, p.codigo())
                    && Filtro.cumple(fPlanNombre, pl.nombre()) && Filtro.cumple(fPlanCodigo, pl.codigo())
                    && Filtro.cumple(fVersionNombre, v.nombre()) && Filtro.cumple(fVersionCodigo, v.codigo())
                    && Filtro.cumple(fTitulo, v.nombre());
            if (cumple) {
                salida.add(planVersionRespuesta(v, p, pl));
            }
        }
        return ok(salida);
    }

    @GetMapping({"/guarani/rest/v1/planes-versiones/{id_plan_version}/actividades",
            "/guarani/rest/v2/planes-versiones/{id_plan_version}/actividades"})
    ResponseEntity<?> actividades(@PathVariable("id_plan_version") String idPlanVersion) {
        Optional<PlanVersion> version = idNumerico(idPlanVersion).flatMap(almacen::planVersion);
        if (version.isEmpty()) {
            return noExiste("El plan version " + idPlanVersion + " no existe.");
        }
        List<ActividadRespuesta> salida = almacen.actividades(version.get().id()).stream()
                .map(a -> new ActividadRespuesta(a.codigo(), a.nombre(), a.optativa())).toList();
        return ok(salida);
    }

    // ------------------------------------------------------------------ notificaciones

    @PostMapping({"/guarani/rest/v1/notificaciones-pagos", "/guarani/rest/v2/notificaciones-pagos"})
    ResponseEntity<?> notificarPago(@RequestBody(required = false) NotificacionPago cuerpo) {
        if (cuerpo == null || cuerpo.transaccion() == null) {
            return solicitudInvalida("Falta el campo transaccion.");
        }
        if (!"P".equals(cuerpo.estado()) && !"V".equals(cuerpo.estado())) {
            return solicitudInvalida("El estado debe ser P o V.");
        }
        if (!"C".equals(cuerpo.concepto()) && !"P".equals(cuerpo.concepto())) {
            return solicitudInvalida("El concepto debe ser C o P.");
        }
        if (!almacen.transaccionExiste(cuerpo.transaccion())) {
            return noExiste("La inscripcion con Nº transaccion " + cuerpo.transaccion() + " no existe.");
        }
        almacen.notificarPago(cuerpo.transaccion(), cuerpo.estado(), cuerpo.concepto());
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @PostMapping({"/guarani/rest/v1/morosos", "/guarani/rest/v2/morosos"})
    ResponseEntity<?> notificarMorosos(@RequestBody(required = false) Notificacion cuerpo) {
        if (cuerpo == null || cuerpo.fecha() == null || cuerpo.fecha().isBlank()) {
            return solicitudInvalida("Falta el campo fecha.");
        }
        try {
            LocalDate.parse(cuerpo.fecha());
        } catch (DateTimeParseException e) {
            return solicitudInvalida("La fecha debe tener formato AAAA-MM-DD.");
        }
        if (cuerpo.transacciones() == null || cuerpo.transacciones().isEmpty()
                || cuerpo.transacciones().stream().anyMatch(t -> t == null || t <= 0)) {
            return solicitudInvalida("transacciones debe ser una lista de enteros positivos.");
        }
        almacen.notificarMorosos(cuerpo.transacciones(), cuerpo.fecha());
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    // ------------------------------------------------------------------ soporte

    @ExceptionHandler(SolicitudInvalida.class)
    ResponseEntity<ProblemDetail> solicitudInvalidaExcepcion(SolicitudInvalida e) {
        return problema(HttpStatus.BAD_REQUEST, CODIGO_SOLICITUD, e.getMessage());
    }

    private List<Propuesta> listarPropuestas(String codigo, String nombre, String raCodigo, String raNombre,
            String order) {
        Filtro fCodigo = Filtro.de(codigo);
        Filtro fNombre = Filtro.de(nombre);
        Filtro fRaCodigo = Filtro.de(raCodigo);
        Filtro fRaNombre = Filtro.de(raNombre);
        Comparator<Propuesta> orden = orden(order == null ? ORDEN_DEFECTO : order);
        return almacen.propuestas().stream()
                .filter(p -> Filtro.cumple(fCodigo, p.codigo()))
                .filter(p -> Filtro.cumple(fNombre, p.nombre()))
                .filter(p -> (fRaCodigo == null && fRaNombre == null) || p.responsables().stream()
                        .anyMatch(r -> Filtro.cumple(fRaCodigo, r.codigo()) && Filtro.cumple(fRaNombre, r.nombre())))
                .sorted(orden)
                .toList();
    }

    /** Orden {@code +/-campo}, con campo {@code propuesta_codigo} o {@code propuesta_nombre}. */
    static Comparator<Propuesta> orden(String order) {
        // En query string el "+" llega como espacio: se normaliza.
        String o = order.strip();
        boolean descendente = o.startsWith("-");
        String campo = o.startsWith("-") || o.startsWith("+") ? o.substring(1) : o;
        Comparator<Propuesta> comparador = switch (campo) {
            case "propuesta_codigo" -> Comparator.comparing(Propuesta::codigo);
            case "propuesta_nombre" -> Comparator.comparing(Propuesta::nombre);
            default -> throw new SolicitudInvalida("Orden no soportado: " + order);
        };
        return descendente ? comparador.reversed() : comparador;
    }

    private Optional<Propuesta> almacenPropuesta(String id) {
        return idNumerico(id).flatMap(almacen::propuesta);
    }

    private static Optional<Integer> idNumerico(String id) {
        try {
            return Optional.of(Integer.parseInt(id));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    private static PropuestaV1 comoV1(Propuesta p) {
        return new PropuestaV1(p.id(), p.codigo(), p.nombre(), p.nombreAbreviado(),
                new ReferenciaTipo(p.tipo().tipo(), p.tipo().descripcion()),
                p.responsables().stream().map(ControladorPropuestasGuarani::responsableRespuesta).toList());
    }

    private static PropuestaV2 comoV2(Propuesta p) {
        return new PropuestaV2(p.id(), p.nombreAbreviado(), p.plan(), p.planCobrable(), p.transaccion());
    }

    private static ResponsableRespuesta responsableRespuesta(ResponsableAcademica r) {
        return new ResponsableRespuesta(r.id(), r.codigo(), r.nombre());
    }

    private static PlanVersionRespuesta planVersionRespuesta(PlanVersion v, Propuesta p, Plan pl) {
        return new PlanVersionRespuesta(v.id(), v.codigo(), v.nombre(), v.estado(), v.fechaVigencia(),
                new PropuestaPlanRespuesta(p.id(), p.codigo(), p.nombre(), p.tipo().descripcion()),
                new PlanRespuesta(pl.id(), pl.codigo(), pl.nombre(), pl.estado()));
    }

    private static <T> ResponseEntity<T> ok(T cuerpo) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(cuerpo);
    }

    private static ResponseEntity<ProblemDetail> noExiste(String detalle) {
        return problema(HttpStatus.NOT_FOUND, CODIGO_NO_EXISTE, detalle);
    }

    private static ResponseEntity<ProblemDetail> solicitudInvalida(String detalle) {
        return problema(HttpStatus.BAD_REQUEST, CODIGO_SOLICITUD, detalle);
    }

    private static ResponseEntity<ProblemDetail> problema(HttpStatus estado, String codigo, String detalle) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(estado, detalle);
        problema.setTitle(estado.getReasonPhrase());
        problema.setProperty("codigo", codigo);
        return ResponseEntity.status(estado).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(problema);
    }

    /** Filtro del spec: {@code condicion;valor}. Sin {@code ;} la condicion es {@code es_igual_a}. */
    record Filtro(String condicion, String valor) {

        static Filtro de(String crudo) {
            if (crudo == null) {
                return null;
            }
            int corte = crudo.indexOf(';');
            Filtro f = corte < 0 ? new Filtro("es_igual_a", crudo)
                    : new Filtro(crudo.substring(0, corte), crudo.substring(corte + 1));
            if (!CONDICIONES.contains(f.condicion())) {
                throw new SolicitudInvalida("Condicion de filtro no soportada: " + f.condicion());
            }
            return f;
        }

        static boolean cumple(Filtro f, String campo) {
            if (f == null) {
                return true;
            }
            String v = campo == null ? "" : campo.toLowerCase(Locale.ROOT);
            String ref = f.valor().toLowerCase(Locale.ROOT);
            return switch (f.condicion()) {
                case "es_igual_a" -> v.equals(ref);
                case "es_distinto_de" -> !v.equals(ref);
                case "contiene" -> v.contains(ref);
                case "no_contiene" -> !v.contains(ref);
                case "comienza_con" -> v.startsWith(ref);
                case "termina_con" -> v.endsWith(ref);
                default -> throw new SolicitudInvalida("Condicion de filtro no soportada: " + f.condicion());
            };
        }

        private static final List<String> CONDICIONES = List.of("es_igual_a", "es_distinto_de", "contiene",
                "no_contiene", "comienza_con", "termina_con");
    }

    /** Error de cliente: se responde 400 con el codigo propio. */
    static final class SolicitudInvalida extends RuntimeException {
        SolicitudInvalida(String mensaje) {
            super(mensaje);
        }
    }
}
