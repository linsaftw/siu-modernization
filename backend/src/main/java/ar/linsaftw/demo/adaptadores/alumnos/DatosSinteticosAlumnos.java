package ar.linsaftw.demo.adaptadores.alumnos;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * Datos sinteticos deterministas de las operaciones de alumnos solo v2 de guarani_v2.json:
 * {@code alumnos-cambios-calidades}, {@code alumnos-no-regulares} y {@code alumnos-pasivos}.
 *
 * <p>Forma: las records siguen las definiciones {@code AlumnosCambiosCalidades}, {@code HistorialCambiosCalidades},
 * {@code AlumnosNoRegulares}, {@code HistorialNoRegulares}, {@code causasNoRegulares}, {@code AlumnosPasivos} y
 * {@code HistorialPasivos}. Los nombres de componente son los del spec (snake_case) para que Jackson serialice
 * exactamente esas claves. Las fechas de historial se guardan como texto: {@code AAAA-MM-DD} o
 * {@code AAAA-MM-DD HH:MM:SS}; el filtro usa los primeros 10 caracteres.
 *
 * <p>SINTETICO: no son alumnos ni movimientos reales. Los motivos de calidad usan los codigos y nombres del
 * spec ({@code motivo_calidad}), el resto es inventado.
 */
final class DatosSinteticosAlumnos {

    record HistorialCambioCalidad(String fecha, String calidad, int motivo_calidad, String motivo_calidad_nombre,
            String motivo_calidad_descripcion) {
    }

    record AlumnoCambioCalidad(int persona, int propuesta, String propuesta_nombre_abreviado, int plan,
            String plan_cobrable, int nro_transaccion, List<HistorialCambioCalidad> historial) {
    }

    record CausaNoRegular(int causa, String causa_nombre) {
    }

    record HistorialNoRegular(String fecha_perdida_regularidad, String fecha_readmision, List<CausaNoRegular> causas) {
    }

    record AlumnoNoRegular(int persona, int propuesta, String propuesta_nombre_abreviado, int plan,
            String plan_cobrable, int nro_transaccion, List<HistorialNoRegular> historial) {
    }

    record HistorialPasivo(String fecha_pasivo, String fecha_activo, int motivo_calidad, String motivo_calidad_nombre,
            String motivo_calidad_descripcion) {
    }

    record AlumnoPasivo(int persona, int propuesta, String propuesta_nombre_abreviado, int plan,
            String plan_cobrable, int nro_transaccion, List<HistorialPasivo> historial) {
    }

    /**
     * Filtros comunes del spec. {@code motivo} solo aplica a cambios de calidad y pasivos; {@code cobrable} es
     * "S" o "N" ya normalizado en mayusculas, o null.
     */
    record Filtros(LocalDate desde, LocalDate hasta, Integer persona, Integer propuesta, Integer plan,
            String cobrable, Integer nroTransaccion, Integer motivo) {

        boolean coincideAlumno(int personaAlumno, int propuestaAlumno, int planAlumno, String cobrableAlumno,
                int nroAlumno) {
            return (persona == null || persona == personaAlumno)
                    && (propuesta == null || propuesta == propuestaAlumno)
                    && (plan == null || plan == planAlumno)
                    && (cobrable == null || cobrable.equals(cobrableAlumno))
                    && (nroTransaccion == null || nroTransaccion == nroAlumno);
        }

        boolean enRango(String fecha) {
            LocalDate dia = LocalDate.parse(fecha.substring(0, 10));
            return !dia.isBefore(desde) && !dia.isAfter(hasta);
        }

        boolean coincideMotivo(int motivoEntrada) {
            return motivo == null || motivo == motivoEntrada;
        }
    }

    private static final List<AlumnoCambioCalidad> CAMBIOS_CALIDADES = List.of(
            new AlumnoCambioCalidad(1, 101, "TSP-SINT", 1001, "S", 5001, List.of(
                    new HistorialCambioCalidad("2027-02-03 10:00:00", "Activo", 1, "Alta Alumno",
                            "Alta del alumno en la propuesta"),
                    new HistorialCambioCalidad("2027-05-20 09:30:00", "Pasivo", 3, "Pasivo",
                            "Pasa a pasivo por inactividad"))),
            new AlumnoCambioCalidad(2, 102, "LIC-SINT", 1002, "N", 5002, List.of(
                    new HistorialCambioCalidad("2027-04-11 08:45:00", "Activo", 1, "Alta Alumno",
                            "Alta del alumno en la propuesta"),
                    new HistorialCambioCalidad("2027-08-02 14:10:00", "Egresado", 2, "Egreso",
                            "Egreso por finalizacion de la propuesta"))),
            new AlumnoCambioCalidad(3, 101, "TSP-SINT", 1001, "S", 5003, List.of(
                    new HistorialCambioCalidad("2026-11-30 11:00:00", "Activo", 1, "Alta Alumno",
                            "Alta del alumno en la propuesta"))));

    private static final List<AlumnoNoRegular> NO_REGULARES = List.of(
            new AlumnoNoRegular(4, 102, "LIC-SINT", 1002, "S", 5004, List.of(
                    new HistorialNoRegular("2027-03-15", "2027-06-01", List.of(
                            new CausaNoRegular(1, "Falta de cursadas aprobadas"))))),
            new AlumnoNoRegular(1, 101, "TSP-SINT", 1001, "S", 5005, List.of(
                    new HistorialNoRegular("2027-07-10", "2027-09-01", List.of(
                            new CausaNoRegular(2, "Vencimiento de regularidad"),
                            new CausaNoRegular(3, "Sin inscripcion a examen"))))));

    private static final List<AlumnoPasivo> PASIVOS = List.of(
            new AlumnoPasivo(1, 101, "TSP-SINT", 1001, "S", 5006, List.of(
                    new HistorialPasivo("2027-05-20", "2027-09-14", 3, "Pasivo",
                            "Pasa a pasivo por inactividad"))),
            new AlumnoPasivo(3, 103, "PROF-SINT", 1003, "N", 5007, List.of(
                    new HistorialPasivo("2027-01-18", "2027-02-02", 4, "Abandono",
                            "Abandono de la propuesta"))));

    private DatosSinteticosAlumnos() {
    }

    /** Alumnos con algun cambio de calidad en el rango; el historial queda acotado al rango y al motivo. */
    static List<AlumnoCambioCalidad> cambiosCalidades(Filtros f) {
        List<AlumnoCambioCalidad> salida = new ArrayList<>();
        for (AlumnoCambioCalidad a : CAMBIOS_CALIDADES) {
            if (!f.coincideAlumno(a.persona(), a.propuesta(), a.plan(), a.plan_cobrable(), a.nro_transaccion())) {
                continue;
            }
            List<HistorialCambioCalidad> historial = a.historial().stream()
                    .filter(h -> f.enRango(h.fecha()) && f.coincideMotivo(h.motivo_calidad()))
                    .toList();
            if (!historial.isEmpty()) {
                salida.add(new AlumnoCambioCalidad(a.persona(), a.propuesta(), a.propuesta_nombre_abreviado(),
                        a.plan(), a.plan_cobrable(), a.nro_transaccion(), historial));
            }
        }
        return salida;
    }

    /** Alumnos no regulares con perdida o readmision de regularidad en el rango. */
    static List<AlumnoNoRegular> noRegulares(Filtros f) {
        List<AlumnoNoRegular> salida = new ArrayList<>();
        for (AlumnoNoRegular a : NO_REGULARES) {
            if (!f.coincideAlumno(a.persona(), a.propuesta(), a.plan(), a.plan_cobrable(), a.nro_transaccion())) {
                continue;
            }
            List<HistorialNoRegular> historial = a.historial().stream()
                    .filter(h -> f.enRango(h.fecha_perdida_regularidad()) || f.enRango(h.fecha_readmision()))
                    .toList();
            if (!historial.isEmpty()) {
                salida.add(new AlumnoNoRegular(a.persona(), a.propuesta(), a.propuesta_nombre_abreviado(),
                        a.plan(), a.plan_cobrable(), a.nro_transaccion(), historial));
            }
        }
        return salida;
    }

    /** Alumnos pasivos con pasaje a pasivo o reactivacion en el rango. */
    static List<AlumnoPasivo> pasivos(Filtros f) {
        List<AlumnoPasivo> salida = new ArrayList<>();
        for (AlumnoPasivo a : PASIVOS) {
            if (!f.coincideAlumno(a.persona(), a.propuesta(), a.plan(), a.plan_cobrable(), a.nro_transaccion())) {
                continue;
            }
            List<HistorialPasivo> historial = a.historial().stream()
                    .filter(h -> (f.enRango(h.fecha_pasivo()) || f.enRango(h.fecha_activo()))
                            && f.coincideMotivo(h.motivo_calidad()))
                    .toList();
            if (!historial.isEmpty()) {
                salida.add(new AlumnoPasivo(a.persona(), a.propuesta(), a.propuesta_nombre_abreviado(),
                        a.plan(), a.plan_cobrable(), a.nro_transaccion(), historial));
            }
        }
        return salida;
    }
}
