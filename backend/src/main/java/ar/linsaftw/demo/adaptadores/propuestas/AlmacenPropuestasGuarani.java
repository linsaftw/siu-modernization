package ar.linsaftw.demo.adaptadores.propuestas;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Almacen sintetico del subpaquete propuestas-planes-notificaciones (compat Guarani). Propuestas, planes,
 * versiones y actividades son datos fijos de semilla. Las notificaciones (pagos y morosos) solo se anotan
 * en memoria: no envian correo, no tocan pagos ni inscripciones reales. Datos sinteticos unicamente.
 */
@Component
class AlmacenPropuestasGuarani {

    record TipoPropuesta(int tipo, String descripcion) {
    }

    record ResponsableAcademica(int id, String codigo, String nombre) {
    }

    /** Propuesta formativa sintetica. {@code plan} y {@code transaccion} sirven a la forma v2. */
    record Propuesta(int id, String codigo, String nombre, String nombreAbreviado, TipoPropuesta tipo,
            List<ResponsableAcademica> responsables, int plan, String planCobrable, int transaccion) {
    }

    record Plan(int id, String codigo, String nombre, String estado) {
    }

    record PlanVersion(int id, String codigo, String nombre, String estado, String fechaVigencia,
            int propuestaId, int planId) {
    }

    record Actividad(String codigo, String nombre, boolean optativa) {
    }

    static final List<Propuesta> PROPUESTAS = List.of(
            new Propuesta(1001, "PF-SIN-01", "Tecnicatura sintetica en Datos", "TecDatos",
                    new TipoPropuesta(1, "Pregrado sintetico"),
                    List.of(new ResponsableAcademica(1, "RA-SIN-1", "Responsable sintetica 1")),
                    3001, "S", 9001),
            new Propuesta(1002, "PF-SIN-02", "Curso sintetico de Redes", "Redes",
                    new TipoPropuesta(2, "Curso sintetico"), List.of(), 3002, "N", 9002));

    static final List<Plan> PLANES = List.of(
            new Plan(3001, "PLN-SIN-1", "Plan sintetico 2027", "V"),
            new Plan(3002, "PLN-SIN-2", "Plan sintetico de Redes", "V"));

    static final List<PlanVersion> PLAN_VERSIONES = List.of(
            new PlanVersion(2001, "PV-SIN-1", "Version sintetica 2027", "A", "2027-02-01", 1001, 3001),
            new PlanVersion(2002, "PV-SIN-2", "Version sintetica 2026", "N", "2026-02-01", 1002, 3002));

    private static final Map<Integer, List<Actividad>> ACTIVIDADES = Map.of(
            2001, List.of(new Actividad("ACT-SIN-1", "Algebra sintetica", false),
                    new Actividad("ACT-SIN-2", "Optativa sintetica", true)),
            2002, List.of(new Actividad("ACT-SIN-3", "Redes sintetica", false)));

    /** Transacciones de inscripcion sinteticas que existen para notificar pagos. */
    static final Set<Integer> TRANSACCIONES = Set.of(9001, 9002, 9003, 9004, 9005);

    /** Idempotencia: reenviar la misma notificacion no cambia el estado. */
    private final Map<Integer, String> pagosNotificados = new ConcurrentHashMap<>();
    private final Map<Integer, String> morosNotificados = new ConcurrentHashMap<>();

    List<Propuesta> propuestas() {
        return PROPUESTAS;
    }

    Optional<Propuesta> propuesta(int id) {
        return PROPUESTAS.stream().filter(p -> p.id() == id).findFirst();
    }

    List<PlanVersion> planesVersiones() {
        return PLAN_VERSIONES;
    }

    Optional<PlanVersion> planVersion(int id) {
        return PLAN_VERSIONES.stream().filter(v -> v.id() == id).findFirst();
    }

    Optional<Plan> plan(int id) {
        return PLANES.stream().filter(p -> p.id() == id).findFirst();
    }

    Optional<Propuesta> propuestaDeVersion(PlanVersion version) {
        return propuesta(version.propuestaId());
    }

    List<Actividad> actividades(int planVersion) {
        return new ArrayList<>(ACTIVIDADES.getOrDefault(planVersion, List.of()));
    }

    boolean transaccionExiste(int transaccion) {
        return TRANSACCIONES.contains(transaccion);
    }

    /** Registra la notificacion de pago. Repetirla deja el mismo estado (idempotente). */
    void notificarPago(int transaccion, String estado, String concepto) {
        pagosNotificados.put(transaccion, estado + "/" + concepto);
    }

    /** Registra morosos notificados. Repetir una transaccion no la duplica (idempotente). */
    void notificarMorosos(List<Integer> transacciones, String fecha) {
        for (int transaccion : transacciones) {
            morosNotificados.put(transaccion, fecha);
        }
    }
}
