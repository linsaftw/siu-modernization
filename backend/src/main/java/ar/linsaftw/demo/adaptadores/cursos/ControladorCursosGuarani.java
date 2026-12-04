package ar.linsaftw.demo.adaptadores.cursos;

import ar.linsaftw.demo.adaptadores.cursos.AlmacenCursosGuarani.ComisionReg;
import ar.linsaftw.demo.adaptadores.cursos.AlmacenCursosGuarani.CursoReg;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Operaciones Guarani del grupo cursos-comisiones-oferta, en v1 y v2 (forma publica del spec, datos
 * sinteticos). Estados HTTP: solo los que declara el spec para cada operacion. Errores como
 * {@code ProblemDetail} con propiedad {@code codigo}, igual que el resto del namespace compat.
 * Nada de esto es drop-in de Guarani real.
 */
@RestController
class ControladorCursosGuarani {

    static final String CODIGO_SOLICITUD = "COMPAT_SOLICITUD_INVALIDA";
    static final String CODIGO_NO_EXISTE = "COMPAT_RECURSO_NO_EXISTE";
    static final int LIMITE_DEFECTO = 20;
    static final int LIMITE_MAXIMO = 100;

    private final AlmacenCursosGuarani almacen;

    ControladorCursosGuarani(AlmacenCursosGuarani almacen) {
        this.almacen = almacen;
    }

    /** Cuerpo de alta y modificacion de curso (CursoPost / CursoPut del spec). */
    record CursoEscritura(Integer plataforma, Integer id_curso_externo) {
    }

    record Referencia(int id, String nombre) {
    }

    record CursoRespuesta(int id_curso, int id_curso_externo, Referencia plataforma, List<Integer> comisiones) {
    }

    record ActividadRespuesta(String codigo, String nombre) {
    }

    record HorarioRespuesta(String dia, String desde, String hasta) {
    }

    record DocenteComisionRespuesta(String responsabilidad, int docente, String legajo, String documento,
            String apellido, String nombres) {
    }

    record ComisionRespuesta(int comision, String nombre, String catedra, List<String> modalidades,
            List<String> instancias, Referencia turno, Referencia ubicacion, ActividadRespuesta actividad,
            Referencia periodo_lectivo, List<HorarioRespuesta> horarios,
            List<DocenteComisionRespuesta> docentes) {
    }

    record InscripcionCursoRespuesta(String estado) {
    }

    record AlumnoCursoRespuesta(String legajo, String documento_tipo, String documento_nro, String apellido,
            String nombres, List<String> instancias, InscripcionCursoRespuesta inscripcion) {
    }

    record PeriodoRespuesta(String inicio, String fin) {
    }

    record OfertaCursosRespuesta(int propuesta, String propuesta_nombre, int actividad, String actividad_nombre,
            int comision, String comision_nombre, String ubicacion_nombre, String periodo_lectivo_nombre,
            String es_inscripcion_cerrada, int cupo_minimo, int cupo_maximo, List<String> modalidades_cursada,
            List<HorarioRespuesta> horarios, String es_cobrable, List<String> costos, String estado,
            List<DocenteComisionRespuesta> docentes, PeriodoRespuesta periodo_inscripcion,
            PeriodoRespuesta periodo_dictado) {
    }

    // ---------------------------------------------------------------- cursos

    @GetMapping({"/guarani/rest/v1/cursos", "/guarani/rest/v2/cursos"})
    ResponseEntity<?> listarCursos(@RequestParam(required = false) String plataforma,
            @RequestParam(required = false) String limit, @RequestParam(required = false) String page,
            @RequestParam(required = false) String order) {
        Integer filtroPlataforma = plataforma == null ? null : enteroOBadRequest(plataforma, "plataforma");
        Comparator<CursoReg> orden = ordenCursos(order);
        List<CursoReg> lista = almacen.listarCursos(filtroPlataforma, orden);
        return paginar(lista, limit, page, c -> cursoRespuesta(c));
    }

    @PostMapping({"/guarani/rest/v1/cursos", "/guarani/rest/v2/cursos"})
    ResponseEntity<?> crearCurso(@RequestBody(required = false) CursoEscritura cuerpo) {
        int[] validos = validarEscritura(cuerpo);
        if (almacen.plataforma(validos[0]).isEmpty()) {
            return problema(HttpStatus.NOT_FOUND, CODIGO_NO_EXISTE, "La plataforma no existe.");
        }
        Optional<CursoReg> creado = almacen.crearCurso(validos[0], validos[1]);
        if (creado.isEmpty()) {
            throw new SolicitudInvalida("El id_curso_externo ya existe en esa plataforma.");
        }
        return ResponseEntity.status(HttpStatus.CREATED).contentType(MediaType.APPLICATION_JSON)
                .body(cursoRespuesta(creado.get()));
    }

    @GetMapping({"/guarani/rest/v1/cursos/{id_curso}", "/guarani/rest/v2/cursos/{id_curso}"})
    ResponseEntity<?> obtenerCurso(@PathVariable("id_curso") String idCurso) {
        return cursoPorId(idCurso)
                .<ResponseEntity<?>>map(c -> ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON)
                        .body(cursoRespuesta(c)))
                .orElseGet(() -> noExiste("El curso " + idCurso + " no existe."));
    }

    @PutMapping({"/guarani/rest/v1/cursos/{id_curso}", "/guarani/rest/v2/cursos/{id_curso}"})
    ResponseEntity<?> modificarCurso(@PathVariable("id_curso") String idCurso,
            @RequestBody(required = false) CursoEscritura cuerpo) {
        int id = idNumerico(idCurso).orElse(-1);
        int[] validos = validarEscritura(cuerpo);
        if (almacen.curso(id).isEmpty()) {
            return noExiste("El curso " + idCurso + " no existe.");
        }
        if (almacen.plataforma(validos[0]).isEmpty()) {
            return problema(HttpStatus.NOT_FOUND, CODIGO_NO_EXISTE, "La plataforma no existe.");
        }
        if (almacen.actualizarCurso(id, validos[0], validos[1]).isEmpty()) {
            return noExiste("El curso " + idCurso + " no existe.");
        }
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping({"/guarani/rest/v1/cursos/{id_curso}", "/guarani/rest/v2/cursos/{id_curso}"})
    ResponseEntity<?> borrarCurso(@PathVariable("id_curso") String idCurso) {
        int id = idNumerico(idCurso).orElse(-1);
        if (!almacen.borrarCurso(id)) {
            return noExiste("El curso " + idCurso + " no existe.");
        }
        return ResponseEntity.noContent().build();
    }

    @GetMapping({"/guarani/rest/v1/cursos/{id_curso}/alumnos", "/guarani/rest/v2/cursos/{id_curso}/alumnos"})
    ResponseEntity<?> alumnosDelCurso(@PathVariable("id_curso") String idCurso) {
        Optional<CursoReg> curso = cursoPorId(idCurso);
        if (curso.isEmpty()) {
            return noExiste("El curso " + idCurso + " no existe.");
        }
        List<AlumnoCursoRespuesta> alumnos = new ArrayList<>();
        for (int comision : curso.get().comisiones()) {
            for (int n = 1; n <= 2; n++) {
                alumnos.add(new AlumnoCursoRespuesta(
                        "A" + curso.get().id() + "-" + comision + "-" + n,
                        "DNI", String.format("%08d", curso.get().id() * 1000 + comision * 10 + n),
                        "Sintetico", "Alumno " + n, List.of(comision + "-1C"),
                        new InscripcionCursoRespuesta("INSCRIPTO")));
            }
        }
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(alumnos);
    }

    @PutMapping({"/guarani/rest/v1/cursos/{id_curso}/comisiones/{id_comision}",
            "/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}"})
    ResponseEntity<?> vincularComision(@PathVariable("id_curso") String idCurso,
            @PathVariable("id_comision") String idComision) {
        int curso = idNumerico(idCurso).orElse(-1);
        int comision = idNumerico(idComision).orElse(-1);
        if (!almacen.vincular(curso, comision)) {
            return noExiste("El curso " + idCurso + " o la comision " + idComision + " no existe.");
        }
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping({"/guarani/rest/v1/cursos/{id_curso}/comisiones/{id_comision}",
            "/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}"})
    ResponseEntity<?> desvincularComision(@PathVariable("id_curso") String idCurso,
            @PathVariable("id_comision") String idComision) {
        int curso = idNumerico(idCurso).orElse(-1);
        int comision = idNumerico(idComision).orElse(-1);
        if (!almacen.desvincular(curso, comision)) {
            return noExiste("La comision " + idComision + " no esta vinculada al curso " + idCurso + ".");
        }
        return ResponseEntity.noContent().build();
    }

    // -------------------------------------------------------------- comisiones

    @GetMapping({"/guarani/rest/v1/comisiones", "/guarani/rest/v2/comisiones"})
    ResponseEntity<?> listarComisiones(@RequestParam(required = false) String nombre,
            @RequestParam(required = false) String actividad,
            @RequestParam(required = false, name = "actividad_codigo") String actividadCodigo,
            @RequestParam(required = false, name = "con_horarios") String conHorarios,
            @RequestParam(required = false, name = "con_docentes") String conDocentes,
            @RequestParam(required = false) String limit, @RequestParam(required = false) String page,
            @RequestParam(required = false) String order) {
        boolean horarios = esUno(conHorarios);
        boolean docentes = esUno(conDocentes);
        Comparator<ComisionReg> orden = ordenComisiones(order);
        List<ComisionReg> lista = almacen.listarComisiones().stream()
                .filter(c -> nombre == null || c.nombre().toLowerCase().contains(nombre.toLowerCase()))
                .filter(c -> actividad == null || c.actividad().toLowerCase().contains(actividad.toLowerCase()))
                .filter(c -> actividadCodigo == null || c.actividadCodigo().equals(actividadCodigo))
                .sorted(orden)
                .toList();
        return paginar(lista, limit, page, c -> comisionRespuesta(c, horarios, docentes));
    }

    @GetMapping({"/guarani/rest/v1/comisiones/{id_comision}", "/guarani/rest/v2/comisiones/{id_comision}"})
    ResponseEntity<?> obtenerComision(@PathVariable("id_comision") String idComision) {
        Optional<ComisionReg> comision = idNumerico(idComision).flatMap(almacen::comision);
        if (comision.isEmpty()) {
            return noExiste("La comision " + idComision + " no existe.");
        }
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON)
                .body(comisionRespuesta(comision.get(), true, true));
    }

    @GetMapping({"/guarani/rest/v1/comisiones/{id_comision}/docentes",
            "/guarani/rest/v2/comisiones/{id_comision}/docentes"})
    ResponseEntity<?> docentesDeComision(@PathVariable("id_comision") String idComision) {
        Optional<ComisionReg> comision = idNumerico(idComision).flatMap(almacen::comision);
        if (comision.isEmpty()) {
            return noExiste("La comision " + idComision + " no existe.");
        }
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON)
                .body(List.of(docenteTitular(comision.get().id())));
    }

    // ------------------------------------------------------------ oferta-cursos

    @GetMapping({"/guarani/rest/v1/oferta-cursos", "/guarani/rest/v2/oferta-cursos"})
    ResponseEntity<?> ofertaCursos(@RequestParam(required = false, name = "inscripcion_vigente")
            String inscripcionVigente) {
        boolean vigentes = inscripcionVigente == null || esUno(inscripcionVigente);
        List<OfertaCursosRespuesta> oferta = almacen.listarComisiones().stream()
                .filter(c -> c.vigente() == vigentes)
                .map(ControladorCursosGuarani::ofertaDe)
                .toList();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(oferta);
    }

    // ----------------------------------------------------------------- soporte

    private static OfertaCursosRespuesta ofertaDe(ComisionReg c) {
        HorarioRespuesta horario = horarioDeTurno(c.turno());
        return new OfertaCursosRespuesta(
                c.id() + 900, "Propuesta sintetica " + c.actividadCodigo(),
                c.id() + 800, c.actividad(), c.id(), c.nombre(), "Sede sintetica",
                "2027 C1", c.vigente() ? "N" : "S", c.cupoMinimo(), c.cupoMaximo(),
                List.of("PRESENCIAL"), List.of(horario), "N", List.of(), "ACTIVA",
                List.of(docenteTitular(c.id())),
                new PeriodoRespuesta("2027-02-01", "2027-03-15"),
                new PeriodoRespuesta("2027-03-16", "2027-06-30"));
    }

    private ComisionRespuesta comisionRespuesta(ComisionReg c, boolean conHorarios, boolean conDocentes) {
        return new ComisionRespuesta(c.id(), c.nombre(), "Catedra sintetica " + c.actividadCodigo(),
                List.of("PRESENCIAL"), List.of("2027-1C"),
                new Referencia(1, c.turno()), new Referencia(1, "Sede sintetica"),
                new ActividadRespuesta(c.actividadCodigo(), c.actividad()),
                new Referencia(1, "2027 C1"),
                conHorarios ? List.of(horarioDeTurno(c.turno())) : List.of(),
                conDocentes ? List.of(docenteTitular(c.id())) : List.of());
    }

    private CursoRespuesta cursoRespuesta(CursoReg c) {
        String nombre = AlmacenCursosGuarani.PLATAFORMAS.stream()
                .filter(p -> p.id() == c.plataforma()).map(AlmacenCursosGuarani.Plataforma::nombre)
                .findFirst().orElse("");
        return new CursoRespuesta(c.id(), c.idExterno(), new Referencia(c.plataforma(), nombre),
                List.copyOf(c.comisiones()));
    }

    private static HorarioRespuesta horarioDeTurno(String turno) {
        return switch (turno) {
            case "TARDE" -> new HorarioRespuesta("MARTES", "14:00", "16:00");
            case "NOCHE" -> new HorarioRespuesta("JUEVES", "19:00", "21:00");
            default -> new HorarioRespuesta("LUNES", "08:00", "10:00");
        };
    }

    private static DocenteComisionRespuesta docenteTitular(int comision) {
        return new DocenteComisionRespuesta("TITULAR", 5000 + comision, "D-" + comision,
                "2" + String.format("%07d", comision), "Docente", "Sintetico " + comision);
    }

    private Optional<CursoReg> cursoPorId(String idCurso) {
        return idNumerico(idCurso).flatMap(almacen::curso);
    }

    /** Ids de ruta: enteros positivos. Cualquier otra cosa no existe. */
    private static Optional<Integer> idNumerico(String valor) {
        try {
            int n = Integer.parseInt(valor);
            return n > 0 ? Optional.of(n) : Optional.empty();
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    /** Valida plataforma e id externo del cuerpo; devuelve {plataforma, idExterno}. */
    private static int[] validarEscritura(CursoEscritura cuerpo) {
        if (cuerpo == null || cuerpo.plataforma() == null || cuerpo.id_curso_externo() == null) {
            throw new SolicitudInvalida("Faltan plataforma o id_curso_externo.");
        }
        if (cuerpo.plataforma() <= 0 || cuerpo.id_curso_externo() <= 0) {
            throw new SolicitudInvalida("plataforma e id_curso_externo deben ser enteros positivos.");
        }
        return new int[] {cuerpo.plataforma(), cuerpo.id_curso_externo()};
    }

    private static boolean esUno(String valor) {
        return "1".equals(valor);
    }

    private static int enteroOBadRequest(String valor, String nombre) {
        try {
            return Integer.parseInt(valor);
        } catch (NumberFormatException e) {
            throw new SolicitudInvalida("El parametro " + nombre + " debe ser entero.");
        }
    }

    /** Pagina de la lista: limit por defecto 20 (maximo 100), page 0-based por defecto 0. */
    private static <T, R> ResponseEntity<?> paginar(List<T> lista, String limit, String page,
            Function<T, R> mapear) {
        int tamanio = limit == null ? LIMITE_DEFECTO : enteroOBadRequest(limit, "limit");
        int pagina = page == null ? 0 : enteroOBadRequest(page, "page");
        if (tamanio < 1 || tamanio > LIMITE_MAXIMO) {
            throw new SolicitudInvalida("limit debe estar entre 1 y " + LIMITE_MAXIMO + ".");
        }
        if (pagina < 0) {
            throw new SolicitudInvalida("page no puede ser negativo.");
        }
        long desde = (long) pagina * tamanio;
        List<R> salida = lista.stream().skip(desde).limit(tamanio).map(mapear).toList();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(salida);
    }

    /** Orden de cursos: lista separada por comas de {@code +campo} o {@code -campo}. */
    private static Comparator<CursoReg> ordenCursos(String order) {
        Comparator<CursoReg> salida = null;
        for (String termino : terminos(order, "+id_curso")) {
            boolean desc = termino.startsWith("-");
            String campo = termino.substring(1);
            Comparator<CursoReg> criterio = switch (campo) {
                case "id_curso" -> Comparator.comparingInt(CursoReg::id);
                case "id_curso_externo" -> Comparator.comparingInt(CursoReg::idExterno);
                default -> throw new SolicitudInvalida("Campo de orden no soportado: " + campo);
            };
            criterio = desc ? criterio.reversed() : criterio;
            salida = salida == null ? criterio : salida.thenComparing(criterio);
        }
        return salida;
    }

    private static Comparator<ComisionReg> ordenComisiones(String order) {
        Comparator<ComisionReg> salida = null;
        for (String termino : terminos(order, "+actividad")) {
            boolean desc = termino.startsWith("-");
            String campo = termino.substring(1);
            Comparator<ComisionReg> criterio = switch (campo) {
                case "actividad" -> Comparator.comparing(ComisionReg::actividad);
                case "comision" -> Comparator.comparingInt(ComisionReg::id);
                default -> throw new SolicitudInvalida("Campo de orden no soportado: " + campo);
            };
            criterio = desc ? criterio.reversed() : criterio;
            salida = salida == null ? criterio : salida.thenComparing(criterio);
        }
        return salida;
    }

    private static List<String> terminos(String order, String porDefecto) {
        String valor = order == null ? porDefecto : order;
        List<String> salida = new ArrayList<>();
        for (String termino : valor.split(",")) {
            String t = termino.trim();
            if (t.isEmpty()) {
                throw new SolicitudInvalida("order contiene un termino vacio.");
            }
            if (t.charAt(0) != '+' && t.charAt(0) != '-') {
                t = "+" + t;
            }
            salida.add(t);
        }
        return salida;
    }

    private static ResponseEntity<?> noExiste(String detalle) {
        return problema(HttpStatus.NOT_FOUND, CODIGO_NO_EXISTE, detalle);
    }

    private static ResponseEntity<ProblemDetail> problema(HttpStatus estado, String codigo, String detalle) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(estado, detalle);
        problema.setTitle(estado.getReasonPhrase());
        problema.setProperty("codigo", codigo);
        return ResponseEntity.status(estado).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(problema);
    }

    @ExceptionHandler(SolicitudInvalida.class)
    ResponseEntity<ProblemDetail> solicitudInvalida(SolicitudInvalida e) {
        return problema(HttpStatus.BAD_REQUEST, CODIGO_SOLICITUD, e.getMessage());
    }

    /** Error de validacion de la solicitud: se traduce a 400 con codigo propio. */
    static final class SolicitudInvalida extends RuntimeException {
        SolicitudInvalida(String mensaje) {
            super(mensaje);
        }
    }
}
