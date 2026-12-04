package ar.linsaftw.demo.adaptadores.cursos;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Almacen transaccional sintetico del grupo cursos-comisiones-oferta (compat Guarani). No hay tabla de
 * cursos Guarani en PostgreSQL, por eso los datos viven en memoria, son deterministas y arrancan con una
 * semilla fija. Todas las operaciones son atomicas (synchronized). Datos sinteticos unicamente.
 */
@Component
class AlmacenCursosGuarani {

    static final List<Plataforma> PLATAFORMAS = List.of(
            new Plataforma(1, "Plataforma sintetica A"),
            new Plataforma(2, "Plataforma sintetica B"));

    record Plataforma(int id, String nombre) {
    }

    /** Comision del catalogo sintetico; {@code vigente} indica periodo de inscripcion abierto. */
    record ComisionReg(int id, String nombre, String actividadCodigo, String actividad, String turno,
            boolean vigente, int cupoMinimo, int cupoMaximo) {
    }

    /** Curso Guarani: su plataforma, id externo y comisiones vinculadas. */
    record CursoReg(int id, int idExterno, int plataforma, Set<Integer> comisiones) {
    }

    private final Map<Integer, CursoReg> cursos = new LinkedHashMap<>();
    private final Map<Integer, ComisionReg> comisiones = new LinkedHashMap<>();
    private int proximoId = 100;

    AlmacenCursosGuarani() {
        comisiones.put(101, new ComisionReg(101, "Comision A-1", "IP01", "Introduccion a la programacion",
                "MANANA", true, 10, 40));
        comisiones.put(102, new ComisionReg(102, "Comision A-2", "IP01", "Introduccion a la programacion",
                "TARDE", true, 10, 40));
        comisiones.put(103, new ComisionReg(103, "Comision B-1", "AM01", "Analisis matematico",
                "NOCHE", false, 5, 30));
        comisiones.put(104, new ComisionReg(104, "Comision C-1", "HC01", "Historia contemporanea",
                "MANANA", true, 5, 25));
        cursos.put(1, new CursoReg(1, 1001, 1, new LinkedHashSet<>(List.of(101, 102))));
        cursos.put(2, new CursoReg(2, 2002, 2, new LinkedHashSet<>(List.of(104))));
        cursos.put(3, new CursoReg(3, 1003, 1, new LinkedHashSet<>()));
    }

    /** Lista de cursos ya filtrada por plataforma y ordenada; la paginacion la hace el controlador. */
    synchronized List<CursoReg> listarCursos(Integer plataforma, Comparator<CursoReg> orden) {
        return cursos.values().stream()
                .filter(c -> plataforma == null || c.plataforma() == plataforma)
                .sorted(orden)
                .toList();
    }

    synchronized Optional<CursoReg> curso(int id) {
        return Optional.ofNullable(cursos.get(id));
    }

    synchronized Optional<Plataforma> plataforma(int id) {
        return PLATAFORMAS.stream().filter(p -> p.id() == id).findFirst();
    }

    /** Alta de curso. Devuelve vacio si el id externo ya existe en la plataforma. */
    synchronized Optional<CursoReg> crearCurso(int plataforma, int idExterno) {
        boolean duplicado = cursos.values().stream()
                .anyMatch(c -> c.plataforma() == plataforma && c.idExterno() == idExterno);
        if (duplicado) {
            return Optional.empty();
        }
        CursoReg nuevo = new CursoReg(proximoId++, idExterno, plataforma, new LinkedHashSet<>());
        cursos.put(nuevo.id(), nuevo);
        return Optional.of(nuevo);
    }

    /** Actualiza plataforma e id externo; devuelve vacio si el curso no existe. */
    synchronized Optional<CursoReg> actualizarCurso(int id, int plataforma, int idExterno) {
        CursoReg actual = cursos.get(id);
        if (actual == null) {
            return Optional.empty();
        }
        CursoReg nuevo = new CursoReg(id, idExterno, plataforma, actual.comisiones());
        cursos.put(id, nuevo);
        return Optional.of(nuevo);
    }

    synchronized boolean borrarCurso(int id) {
        return cursos.remove(id) != null;
    }

    /** Vincula una comision a un curso. Devuelve false si el curso o la comision no existen. */
    synchronized boolean vincular(int idCurso, int idComision) {
        CursoReg c = cursos.get(idCurso);
        if (c == null || !comisiones.containsKey(idComision)) {
            return false;
        }
        c.comisiones().add(idComision);
        return true;
    }

    /** Desvincula; false si el curso no existe o la comision no estaba vinculada. */
    synchronized boolean desvincular(int idCurso, int idComision) {
        CursoReg c = cursos.get(idCurso);
        return c != null && c.comisiones().remove(idComision);
    }

    synchronized List<ComisionReg> listarComisiones() {
        return new ArrayList<>(comisiones.values());
    }

    synchronized Optional<ComisionReg> comision(int id) {
        return Optional.ofNullable(comisiones.get(id));
    }

    /** Cursos que tienen vinculada la comision indicada; usado para derivar alumnos y oferta. */
    synchronized Set<Integer> cursosDeComision(int idComision) {
        Set<Integer> salida = new LinkedHashSet<>();
        cursos.values().forEach(c -> {
            if (c.comisiones().contains(idComision)) {
                salida.add(c.id());
            }
        });
        return salida;
    }
}
