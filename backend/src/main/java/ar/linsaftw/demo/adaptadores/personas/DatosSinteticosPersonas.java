package ar.linsaftw.demo.adaptadores.personas;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Datos sinteticos deterministas del grupo personas-docentes-alumnos del adaptador Guarani. No hay tablas de
 * personas en las migraciones de la demo, asi que viven en memoria. Todo es ficticio (dominio example.test).
 */
final class DatosSinteticosPersonas {

    /** Tipos de documento sinteticos: 1 = DNI, 2 = pasaporte. */
    static final int TIPO_DNI = 1;
    static final int TIPO_PASAPORTE = 2;

    record Persona(int id, int tipoDocumento, String numeroDocumento, String usuario, String pais, String apellido,
            String nombres, String legajo, String genero, String fechaNacimiento, String email, String telefono,
            boolean alumno, Integer docente) {
    }

    record Actividad(String tipoActividad, String actividad, String horario, String ubicacion, String modalidad) {
    }

    record Historial(String tituloAraucano, String tituloNombre, String actividadCodigo, String actividadNombre,
            String nota, String resultado, String fecha) {
    }

    static final List<Persona> PERSONAS = List.of(
            new Persona(1, TIPO_DNI, "30111222", "lferrer", "AR", "Ferrer", "Lucia", "LEG-0001", "F",
                    "1995-04-12", "lferrer@example.test", "+54 11 5550-0001", true, 101),
            new Persona(2, TIPO_DNI, "31222333", "mrios", "AR", "Rios", "Martin", "LEG-0002", "M",
                    "1993-09-30", "mrios@example.test", "+54 11 5550-0002", false, 102),
            new Persona(3, TIPO_DNI, "28333444", "cnavarro", "AR", "Navarro", "Carla", "LEG-0003", "F",
                    "1988-01-21", "cnavarro@example.test", "+54 11 5550-0003", true, 103),
            new Persona(4, TIPO_PASAPORTE, "AAB123456", "jperez", "PY", "Perez", "Javier", "LEG-0004", "M",
                    "2001-07-05", "jperez@example.test", "+595 21 555-0004", true, null));

    /** Actividades de agenda por persona (la fecha vive al inicio de {@code horario}, formato AAAA-MM-DD). */
    static final Map<Integer, List<Actividad>> AGENDA = Map.of(
            1, List.of(
                    new Actividad("CURSADA", "Analisis Matematico I", "2027-03-10 08:00-10:00", "Aula 12", "PRESENCIAL"),
                    new Actividad("CURSADA", "Fisica I", "2027-03-11 14:00-16:00", "Campus virtual", "VIRTUAL")),
            3, List.of(
                    new Actividad("CURSADA", "Programacion I", "2027-03-10 18:00-20:00", "Lab 3", "PRESENCIAL")),
            4, List.of(
                    new Actividad("EXAMEN", "Algebra", "2027-03-12 09:00-11:00", "Aula 5", "PRESENCIAL")));

    /** Historial academico sintetico por persona. */
    static final Map<Integer, List<Historial>> HISTORIAL = Map.of(
            1, List.of(
                    new Historial("TIT-SINT-001", "Analista Universitario en Sistemas", "ACT-101",
                            "Analisis Matematico I", "8.00", "Aprobado", "2027-02-20"),
                    new Historial("TIT-SINT-001", "Analista Universitario en Sistemas", "ACT-102",
                            "Fisica I", "7.00", "Aprobado", "2027-02-27")),
            3, List.of(
                    new Historial("TIT-SINT-002", "Tecnicatura en Desarrollo", "ACT-201",
                            "Programacion I", "9.00", "Aprobado", "2027-03-01")));

    /** Comisiones sinteticas por docente: codigo de comision y nombre. */
    static final Map<Integer, List<Comision>> COMISIONES = Map.of(
            101, List.of(new Comision(1001, "Analisis Matematico I - Comision A", "Catedra 1", "TITULAR")),
            102, List.of(new Comision(1002, "Fisica I - Comision B", "Catedra 2", "AUXILIAR")),
            103, List.of(new Comision(1003, "Programacion I - Comision C", "Catedra 3", "TITULAR")));

    record Comision(int comision, String nombre, String catedra, String responsabilidad) {
    }

    /** Llamados a mesa sinteticos por docente (rol en la mesa). */
    static final Map<Integer, List<Llamado>> MESAS = Map.of(
            101, List.of(new Llamado(5001, "2027-03-15", "09:00", "11:00", 30, "PRESIDENTE")),
            103, List.of(new Llamado(5002, "2027-03-18", "14:00", "16:00", 25, "VOCAL")));

    record Llamado(int llamadoMesa, String fecha, String horaInicio, String horaFinalizacion, int cupo, String rol) {
    }

    static Persona porId(int id) {
        return PERSONAS.stream().filter(p -> p.id() == id).findFirst().orElse(null);
    }

    static Persona porDocente(int idDocente) {
        return PERSONAS.stream().filter(p -> p.docente() != null && p.docente() == idDocente).findFirst()
                .orElse(null);
    }

    static List<Persona> docentes() {
        return PERSONAS.stream().filter(p -> p.docente() != null).toList();
    }

    /** Claves exactas de cada definicion del spec (guarani_v1/v2.json), usadas para armar cada respuesta. */
    static final List<String> CLAVES_CONTACTO = List.of("email", "telefono", "persona");
    static final List<String> CLAVES_AGENDA = List.of("tipo_actividad", "tipo_persona", "legajo", "actividad",
            "horario", "ubicacion", "modalidad");
    static final List<String> CLAVES_HISTORIA_V1 = List.of("titulo_araucano", "titulo_nombre",
            "responsable_academica", "propuesta", "propuesta_nombre", "plan_alumno", "titulo_esta_cumplido",
            "nro_resolucion_ministerial", "nro_resolucion_coneau", "nro_resolucion_spu", "nro_disposicion_spu",
            "nro_resolucion_institucion", "fecha_ingreso", "fecha_egreso", "tiene_sanciones",
            "titulo_anterior_nivel", "titulo_anterior_origen", "titulo_anterior_nacionalidad",
            "titulo_anterior_institucion", "titulo_anterior_denominacion", "titulo_anterior_revalidado",
            "titulo_anterior_nro_resolucion", "titulo_apto_ejercicio", "plan_vigente", "tipo", "actividad_nombre",
            "actividad_codigo", "creditos", "fecha", "nota", "resultado", "folio_fisico", "acta_resolucion",
            "promedio", "promedio_sin_aplazos", "forma_aprobacion", "es_optativa");
    static final List<String> CLAVES_HISTORIA_V2 = Stream.concat(CLAVES_HISTORIA_V1.stream(),
            Stream.of("fecha_inicio_tramite", "nro_expediente")).toList();
    static final List<String> CLAVES_PERSONA = List.of("apellido", "nombres", "nombres_elegido",
            "apellido_nombres_ley", "genero", "fecha_nacimiento", "nacionalidad", "legajo", "pais_origen",
            "codigo_pais_procedencia", "nombre_pais_procedencia", "codigo_provincia_procedencia",
            "nombre_provincia_procedencia", "codigo_localidad_procedencia", "nombre_localidad_procedencia",
            "direccion_procedencia", "telefono_fijo", "telefono_celular", "mail", "documento");
    static final List<String> CLAVES_DOCENTE = List.of("docente", "legajo", "pais_documento", "tipo_documento",
            "nro_documento", "apellido", "nombres", "email");
    static final List<String> CLAVES_RESPONSABILIDAD = List.of("responsabilidad", "comision");
    static final List<String> CLAVES_COMISION = List.of("comision", "nombre", "catedra", "modalidades",
            "instancias", "turno", "ubicacion", "actividad", "periodo_lectivo", "horarios", "docentes");
    static final List<String> CLAVES_ROL_MESA = List.of("rol", "llamado_mesa");
    static final List<String> CLAVES_LLAMADO = List.of("llamado_mesa", "fecha", "hora_inicio",
            "hora_finalizacion", "cupo", "mesa_examen");
    static final List<String> CLAVES_ALUMNO = List.of("email", "telefono");

    /** Construye un mapa con TODAS las claves de la definicion; las ausentes quedan en null. */
    static Map<String, Object> registro(List<String> claves, Map<String, Object> valores) {
        Map<String, Object> salida = new LinkedHashMap<>();
        for (String clave : claves) {
            salida.put(clave, valores.get(clave));
        }
        return salida;
    }

    private DatosSinteticosPersonas() {
    }
}
